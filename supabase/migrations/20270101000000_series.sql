-- Arcanum: manga, cómics y series por tomos. Ejecutar una sola vez, después de las migraciones anteriores.
begin;

create type book_kind as enum ('book', 'manga', 'comic');
-- Una serie existe mientras tenga al menos un tomo.
create table series (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  kind book_kind not null,
  total_volumes integer check (total_volumes between 1 and 2000), -- null: no se sabe cuántos son
  created_at timestamptz not null default now()
);
create unique index series_title on series (kind, lower(title));
alter table series enable row level security;
create policy owner_only on series for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));
revoke all on series from anon, authenticated;
grant select, insert, update, delete on series to authenticated, service_role;

-- Los libros que ya existen quedan como «Libro», sin serie.
alter table books add column kind book_kind not null default 'book', add column series_id uuid references series (id), add column volume integer check (volume between 0 and 2000);
create unique index books_volume on books (series_id, volume) where volume is not null;

create function drop_empty_series() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.series s where not exists (select 1 from public.books b where b.series_id = s.id);
  return null;
end $$;
create trigger empty_series after delete or update of series_id on books for each statement execute function drop_empty_series();

-- Indica el tipo de una obra y su lugar en una serie, que se crea si no existe.
create function set_series(p_book uuid, p_kind public.book_kind, p_series text, p_volume integer) returns void
language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  if btrim(coalesce(p_series, '')) <> '' then
    insert into public.series as s (title, kind) values (btrim(p_series), p_kind) on conflict (kind, lower(title)) do update set title = s.title returning id into v_id;
  end if;
  update public.books set kind = p_kind, series_id = v_id, volume = case when v_id is not null then p_volume end where id = p_book;
exception when unique_violation then
  raise exception 'El tomo % ya está en esa serie', p_volume;
end $$;

create function add_work(
  p_title text, p_authors text[], p_genres text[], p_synopsis text, p_kind public.book_kind, p_series text, p_volume integer, p_isbn text, p_publisher text, p_year integer,
  p_pages integer, p_format public.book_format, p_cover text, p_source text, p_wishlist boolean
) returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid := public.create_book(p_title, p_authors, p_genres, p_synopsis, p_isbn, p_publisher, p_year, p_pages, p_format, p_cover, p_source, p_wishlist);
begin
  perform public.set_series(v_id, p_kind, p_series, p_volume);
  return v_id;
end $$;
create function save_work(p_id uuid, p_title text, p_authors text[], p_genres text[], p_synopsis text, p_kind public.book_kind, p_series text, p_volume integer) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.update_book(p_id, p_title, p_authors, p_genres, p_synopsis);
  perform public.set_series(p_id, p_kind, p_series, p_volume);
end $$;

-- Corrige la serie. Los tomos llamados «Serie 3» siguen su nuevo nombre.
create function edit_series(p_id uuid, p_title text, p_kind public.book_kind, p_total integer) returns void
language plpgsql set search_path = '' as $$
declare v_old text;
begin
  select title into v_old from public.series where id = p_id;
  if v_old is null then raise exception 'La serie no existe'; end if;
  update public.series set title = btrim(p_title), kind = p_kind, total_volumes = p_total where id = p_id;
  update public.books set kind = p_kind, title = case when title = v_old || ' ' || volume then btrim(p_title) || ' ' || volume else title end where series_id = p_id;
exception when unique_violation then
  raise exception 'Ya tienes otra serie con ese nombre';
end $$;

-- Registra de una vez los tomos «del 1 al 12». Los que ya existen no se repiten ni se corrigen; solo pasan al destino elegido.
create function add_volumes(
  p_series text, p_kind public.book_kind, p_from integer, p_to integer, p_total integer, p_authors text[], p_genres text[], p_publisher text, p_format public.book_format, p_pages integer,
  p_place text, p_condition public.book_condition, p_date date
) returns void language plpgsql set search_path = '' as $$
declare v_title text; v_book uuid;
begin
  if p_place not in ('wishlist', 'library', 'none') then raise exception 'Destino desconocido'; end if;
  if p_from > p_to then raise exception 'El primer tomo debe ser menor que el último'; end if;
  if p_to - p_from >= 200 then raise exception 'Agrega como máximo 200 tomos a la vez'; end if;
  v_title := coalesce((select title from public.series where kind = p_kind and lower(title) = lower(btrim(p_series))), btrim(p_series));
  for n in p_from..p_to loop
    select b.id into v_book from public.books b join public.series s on s.id = b.series_id where s.kind = p_kind and s.title = v_title and b.volume = n;
    if v_book is null then
      v_book := public.add_work(v_title || ' ' || n, p_authors, p_genres, null, p_kind, v_title, n, null, p_publisher, null, p_pages, p_format, null, 'manual', false);
    end if;
    if p_place <> 'none' and not exists (select 1 from public.library l join public.editions e on e.id = l.edition_id where e.book_id = v_book) then
      if p_place = 'wishlist' then
        perform public.add_to_wishlist(v_book);
      else
        insert into public.library (edition_id, acquisition, condition, acquired_on)
        select id, 'other', p_condition, p_date from public.editions where book_id = v_book order by created_at, id limit 1;
        delete from public.wishlist where book_id = v_book;
      end if;
    end if;
  end loop;
  update public.series set total_volumes = p_total where p_total is not null and kind = p_kind and title = v_title;
end $$;

-- Agrega lo que preparó la aplicación, todo o nada. Nunca cambia ni borra lo que ya existe.
-- Los elementos con id ya existen; los demás se enlazan por su posición en la lista (desde 0).
create or replace function import_library(p jsonb) returns void -- una biblioteca grande tarda más que el límite habitual
language plpgsql set search_path = '' set statement_timeout = '60s' as $$
declare v_books uuid[]; v_editions uuid[]; x jsonb; w jsonb; v_n bigint; v_book integer; v_id uuid; v_name text; v_auto boolean;
begin
  if jsonb_array_length(p->'editions') > 10000 then raise exception 'El archivo es demasiado grande. Divídelo en partes.'; end if;
  select array_agg((t.v->>'id')::uuid order by t.n) into v_books from jsonb_array_elements(p->'books') with ordinality t(v, n);
  select array_agg((t.v->>'id')::uuid order by t.n) into v_editions from jsonb_array_elements(p->'editions') with ordinality t(v, n);
  v_auto := coalesce((select auto_alert from public.settings where user_id = auth.uid()), true);

  for x, v_n in select t.v, t.n from jsonb_array_elements(p->'editions') with ordinality t(v, n) loop
    continue when v_editions[v_n] is not null;
    v_book := (x->>'book')::integer + 1;
    if v_books[v_book] is null then
      w := x->'work'; -- la primera edición de un libro nuevo trae sus datos
      v_books[v_book] := public.create_book(w->>'title', array(select jsonb_array_elements_text(w->'authors')), array(select jsonb_array_elements_text(w->'genres')), w->>'synopsis',
        x->>'isbn', x->>'publisher', (x->>'year')::integer, (x->>'pages')::integer, (x->>'format')::public.book_format, x->>'cover', 'import', false);
      select id into v_id from public.editions where book_id = v_books[v_book];
      perform public.set_series(v_books[v_book], coalesce(w->>'kind', 'book')::public.book_kind, w->>'series', (w->>'volume')::integer);
      update public.series s set total_volumes = (w->>'total')::integer from public.books b where b.id = v_books[v_book] and s.id = b.series_id and s.total_volumes is null and w->>'total' is not null;
    else
      v_id := public.save_edition(null, v_books[v_book], x->>'isbn', x->>'publisher', (x->>'year')::integer, (x->>'pages')::integer, (x->>'format')::public.book_format, x->>'cover', 'import');
    end if;
    update public.editions set created_at = clock_timestamp() where id = v_id; -- conserva el orden del archivo
    v_editions[v_n] := v_id;
  end loop;

  for x, v_n in select t.v, t.n from jsonb_array_elements(p->'books') with ordinality t(v, n) loop
    v_id := null;
    if x->>'wish' is not null then
      insert into public.wishlist (book_id, added_at) values (v_books[v_n], least(now(), ((x->>'wish')::date + time '12:00') at time zone 'America/Santiago'))
      on conflict (user_id, book_id) do nothing returning id into v_id;
    end if;
    if v_id is not null then
      if jsonb_typeof(x->'alerts') = 'array' then
        insert into public.price_alerts (wishlist_id, kind, condition, percent, target_clp, reference_clp, enabled)
        select v_id, (a->>'kind')::public.alert_kind, (a->>'condition')::public.book_condition, (a->>'percent')::numeric, (a->>'target')::integer, (a->>'reference')::integer, (a->>'enabled')::boolean
        from jsonb_array_elements(x->'alerts') a;
      elsif v_auto then
        insert into public.price_alerts (wishlist_id, kind) values (v_id, 'any_drop');
      end if;
    end if;
    for v_name in select jsonb_array_elements_text(x->'collections') loop
      insert into public.collections (name) values (v_name) on conflict (user_id, name) do nothing;
      insert into public.collection_books (collection_id, book_id) select id, v_books[v_n] from public.collections where user_id = auth.uid() and name = v_name on conflict do nothing;
    end loop;
  end loop;

  for x in select jsonb_array_elements(p->'copies') loop
    insert into public.library (edition_id, acquisition, condition, acquired_on)
    values (v_editions[(x->>'edition')::integer + 1], (x->>'acquisition')::public.acquisition_kind, (x->>'condition')::public.book_condition, (x->>'date')::date) returning id into v_id;
    if x->>'acquisition' = 'purchase' then
      insert into public.purchases (library_id, store_id, price_clp, shipping_clp, purchased_on) values (v_id, (x->>'store')::uuid, (x->>'price')::integer, (x->>'shipping')::integer, (x->>'date')::date);
    end if;
  end loop;

  for x in select jsonb_array_elements(p->'readings') loop
    insert into public.reading_progress (book_id, edition_id, status, current_page, total_pages, started_on, finished_on, created_at)
    select e.book_id, e.id, (x->>'status')::public.reading_status, (x->>'page')::integer, (x->>'pages')::integer, (x->>'start')::date, (x->>'end')::date, clock_timestamp()
    from public.editions e where e.id = v_editions[(x->>'edition')::integer + 1] returning id into v_id;
    -- Una edición que ya existía sin páginas las necesita para seguir la lectura.
    update public.editions set page_count = (x->>'pages')::integer where id = v_editions[(x->>'edition')::integer + 1] and page_count is null;
    insert into public.reading_history (reading_id, read_on, from_page, to_page, created_at)
    select v_id, (a.v->>'date')::date, (a.v->>'from')::integer, (a.v->>'to')::integer, clock_timestamp() from jsonb_array_elements(x->'advances') with ordinality a(v, n) order by a.n;
  end loop;

  for x in select jsonb_array_elements(p->'offers') loop
    v_id := null;
    insert into public.offers (edition_id, store_id, condition, url, price_clp, list_price_clp, shipping_clp, in_stock, checked_at)
    values (v_editions[(x->>'edition')::integer + 1], (x->>'store')::uuid, (x->>'condition')::public.book_condition, x->>'url', (x->>'price')::integer, (x->>'list')::integer, (x->>'shipping')::integer,
      (x->>'stock')::boolean, (x->>'checked')::timestamp at time zone 'America/Santiago')
    on conflict do nothing returning id into v_id;
    -- El precio actual lo anota el disparador; aquí van los anteriores, en orden dentro de cada día.
    if v_id is not null then
      insert into public.price_history (offer_id, price_clp, observed_at)
      select v_id, (h.v->>'price')::integer, (h.v->>'date')::timestamp at time zone 'America/Santiago' + h.n * interval '1 millisecond' from jsonb_array_elements(x->'history') with ordinality h(v, n);
    end if;
  end loop;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.set_series(uuid, public.book_kind, text, integer), public.edit_series(uuid, text, public.book_kind, integer), public.import_library(jsonb),
  public.add_volumes(text, public.book_kind, integer, integer, integer, text[], text[], text, public.book_format, integer, text, public.book_condition, date),
  public.save_work(uuid, text, text[], text[], text, public.book_kind, text, integer),
  public.add_work(text, text[], text[], text, public.book_kind, text, integer, text, text, integer, integer, public.book_format, text, text, boolean) to authenticated;

commit;
