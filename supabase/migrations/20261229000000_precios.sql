-- Arcanum, fase 5: comparador de precios. Ejecutar una sola vez, después de las tres migraciones anteriores.
create extension if not exists pg_cron;
create extension if not exists pg_net;
begin;

update public.stores set mode = 'semi_automatic' where slug in ('catalonia', 'buscalibre', 'antartica');

-- Un precio anotado a mano puede no tener enlace.
alter table public.offers alter column url drop not null;
alter table public.offers drop constraint offers_edition_id_store_id_condition_url_key;
alter table public.offers add constraint offers_unique unique nulls not distinct (edition_id, store_id, condition, url);
-- null: el libro no tenía precio antes de alcanzar el objetivo.
alter table public.notifications alter column old_price_clp drop not null;

-- Última consulta de cada edición en cada tienda, aunque no haya encontrado nada.
create table public.price_checks (
  edition_id uuid not null references public.editions (id) on delete cascade,
  store_id uuid not null references public.stores (id),
  checked_at timestamptz not null default now(),
  error text,
  primary key (edition_id, store_id)
);
alter table public.price_checks enable row level security;
create policy owner_only on public.price_checks for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
revoke all on public.price_checks from anon, authenticated;
grant select, insert, update, delete on public.price_checks to authenticated, service_role;

create view public.last_syncs with (security_invoker = true) as
  select distinct on (store_id) store_id, finished_at, offers_updated, error from public.sync_logs order by store_id, started_at desc;
revoke all on public.last_syncs from anon, authenticated;
grant select on public.last_syncs to authenticated, service_role;

create function public.best_price(p_book uuid, p_condition public.book_condition) returns integer
language sql stable set search_path = '' as $$
  select min(o.price_clp) from public.offers o join public.editions e on e.id = o.edition_id
  where e.book_id = p_book and o.condition = p_condition and o.in_stock is distinct from false
$$;

-- Qué falta consultar: ediciones con ISBN en la Feria y enlaces guardados de las tiendas que se leen. Solo libros de la wishlist.
create function public.price_targets(p_book uuid, p_minutes integer) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) - 'last' order by t.last nulls first), '[]') from (
    select x.*, c.checked_at as last from (
      select e.id as edition, e.isbn13 as isbn, s.id as store, s.slug, null::text as url
      from public.editions e cross join public.stores s
      where s.slug = 'feria' and s.enabled and e.isbn13 is not null
        and e.book_id in (select book_id from public.wishlist) and (p_book is null or e.book_id = p_book)
      union
      select e.id, e.isbn13, s.id, s.slug, o.url
      from public.offers o join public.editions e on e.id = o.edition_id join public.stores s on s.id = o.store_id
      where s.slug <> 'feria' and s.mode = 'semi_automatic' and s.enabled and o.url is not null
        and e.book_id in (select book_id from public.wishlist) and (p_book is null or e.book_id = p_book)
    ) x left join public.price_checks c on c.edition_id = x.edition and c.store_id = x.store
    where c.checked_at is null or c.checked_at < now() - make_interval(mins => p_minutes)
  ) t
$$;

-- Guarda lo leído en una tienda para una edición y evalúa las alertas del libro. Si hubo error, conserva los precios anteriores.
create function public.record_prices(p_edition uuid, p_store uuid, p_url text, p_offers jsonb, p_error text) returns integer
language plpgsql set search_path = '' as $$
declare
  v_book uuid; v_before integer[]; v_after integer; v_limit numeric; v_rule record; v_offer uuid; v_saved integer := 0;
  v_conditions public.book_condition[] := array['new', 'used']; i integer; o jsonb;
begin
  insert into public.price_checks (edition_id, store_id, error) values (p_edition, p_store, p_error)
  on conflict (edition_id, store_id) do update set checked_at = now(), error = excluded.error;
  if p_error is not null then return 0; end if;

  select book_id into v_book from public.editions where id = p_edition;
  v_before := array[public.best_price(v_book, 'new'), public.best_price(v_book, 'used')];

  for o in select * from jsonb_array_elements(p_offers) loop
    insert into public.offers as f (edition_id, store_id, condition, url, price_clp, list_price_clp, in_stock)
    values (p_edition, p_store, (o ->> 'condition')::public.book_condition, p_url, (o ->> 'price')::integer, (o ->> 'list')::integer, (o ->> 'stock')::boolean)
    on conflict on constraint offers_unique do update set
      price_clp = excluded.price_clp, list_price_clp = excluded.list_price_clp, in_stock = excluded.in_stock, checked_at = now();
    v_saved := v_saved + 1;
  end loop;
  -- Lo que la tienda ya no ofrece queda agotado, con su último precio.
  update public.offers f set in_stock = false, checked_at = now()
  where f.edition_id = p_edition and f.store_id = p_store and f.url is not null and (p_url is null or f.url = p_url)
    and not exists (select 1 from jsonb_array_elements(p_offers) x where x ->> 'condition' = f.condition::text);

  for i in 1..2 loop
    v_after := public.best_price(v_book, v_conditions[i]);
    continue when v_after is null or v_after >= v_before[i];
    for v_rule in
      select a.*, w.user_id as owner from public.price_alerts a join public.wishlist w on w.id = a.wishlist_id
      where w.book_id = v_book and a.enabled and a.condition = v_conditions[i]
      order by case a.kind when 'target_price' then 1 when 'percent_drop' then 2 else 3 end
    loop
      v_limit := case v_rule.kind when 'target_price' then v_rule.target_clp when 'percent_drop' then v_rule.reference_clp * (1 - v_rule.percent / 100) end;
      continue when v_rule.kind = 'any_drop' and v_before[i] is null;
      continue when v_rule.kind <> 'any_drop' and (v_after > v_limit or v_before[i] <= v_limit);
      select f.id into v_offer from public.offers f join public.editions e on e.id = f.edition_id
      where e.book_id = v_book and f.condition = v_conditions[i] and f.in_stock is distinct from false and f.price_clp = v_after order by f.checked_at desc limit 1;
      insert into public.notifications (user_id, book_id, offer_id, history_id, kind, old_price_clp, new_price_clp)
      select v_rule.owner, v_book, v_offer, h.id, v_rule.kind, v_before[i], v_after
      from public.price_history h where h.offer_id = v_offer order by h.observed_at desc limit 1
      on conflict (user_id, history_id) do nothing;
      exit; -- un solo aviso por cambio
    end loop;
  end loop;
  return v_saved;
end $$;

create function public.log_sync(p_store uuid, p_started timestamptz, p_updated integer, p_error text) returns void
language sql set search_path = '' as $$
  insert into public.sync_logs (store_id, started_at, finished_at, offers_updated, error) values (p_store, p_started, now(), p_updated, p_error)
$$;

-- Revisión diaria. La base llama a la función `precios` con un código que nadie más conoce.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.cron_token (singleton boolean primary key default true check (singleton), token text not null);

create function public.is_cron_token(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.cron_token where token = p_token) $$;

create function public.set_daily_prices(p_active boolean, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'No autorizado'; end if;
  if exists (select 1 from cron.job where jobname = 'arcanum-precios') then perform cron.unschedule('arcanum-precios'); end if;
  if not p_active then return; end if;
  if p_url !~ '^https://[a-z0-9]+\.supabase\.co$' then raise exception 'La dirección del proyecto no es válida'; end if;
  insert into private.cron_token (token) values (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (singleton) do update set token = excluded.token;
  -- Tres turnos por la mañana: los dos últimos solo completan lo que haya quedado pendiente.
  perform cron.schedule('arcanum-precios', '0,20,40 9 * * *', format(
    $job$select net.http_post(url := %L, body := '{"action":"daily"}'::jsonb, timeout_milliseconds := 150000,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-arcanum-cron', (select token from private.cron_token)))$job$,
    p_url || '/functions/v1/precios'));
end $$;
create function public.daily_prices_active() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return public.is_owner() and exists (select 1 from cron.job where jobname = 'arcanum-precios' and active);
end $$;

revoke execute on all functions in schema public from public, anon;
revoke execute on function public.is_cron_token(text) from authenticated;
grant execute on function public.is_cron_token(text) to service_role;
grant execute on function public.best_price(uuid, public.book_condition), public.price_targets(uuid, integer), public.record_prices(uuid, uuid, text, jsonb, text),
  public.log_sync(uuid, timestamptz, integer, text) to authenticated, service_role;
grant execute on function public.set_daily_prices(boolean, text), public.daily_prices_active() to authenticated;

commit;
