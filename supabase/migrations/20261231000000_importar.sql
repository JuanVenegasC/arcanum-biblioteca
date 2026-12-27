-- Arcanum, fase 6: importar una biblioteca. Ejecutar una sola vez, después de las migraciones anteriores.
begin;

-- Agrega lo que preparó la aplicación, todo o nada. Nunca cambia ni borra lo que ya existe.
-- Los elementos con id ya existen; los demás se enlazan por su posición en la lista (desde 0).
create function import_library(p jsonb) returns void -- una biblioteca grande tarda más que el límite habitual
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

revoke execute on function public.import_library(jsonb) from public, anon;
grant execute on function public.import_library(jsonb) to authenticated;

commit;
