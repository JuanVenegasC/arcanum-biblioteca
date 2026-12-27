-- Arcanum, fase 2: operaciones que la aplicación necesita. Ejecutar una sola vez, después del esquema inicial.
begin;

alter table public.settings add column auto_alert boolean not null default true;

-- Añade a la wishlist y, si así está configurado, crea la alerta de cualquier bajada.
create function add_to_wishlist(p_book uuid) returns void
language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.wishlist (book_id) values (p_book) on conflict (user_id, book_id) do nothing returning id into v_id;
  if v_id is not null and coalesce((select auto_alert from public.settings where user_id = auth.uid()), true) then
    insert into public.price_alerts (wishlist_id, kind) values (v_id, 'any_drop');
  end if;
end $$;

-- Crea obra, autores, géneros y su primera edición.
create function create_book(
  p_title text, p_authors text[], p_genres text[], p_synopsis text, p_isbn text, p_publisher text, p_year integer,
  p_pages integer, p_format public.book_format, p_cover text, p_source text, p_wishlist boolean
) returns uuid language plpgsql set search_path = '' as $$
declare v_book uuid; v_id uuid; v_name text; v_pos smallint := 0;
begin
  insert into public.books (title, synopsis) values (btrim(p_title), nullif(btrim(p_synopsis), '')) returning id into v_book;
  foreach v_name in array coalesce(p_authors, '{}') loop
    continue when btrim(v_name) = '';
    v_pos := v_pos + 1;
    insert into public.authors as a (name) values (btrim(v_name)) on conflict (lower(name)) do update set name = a.name returning id into v_id;
    insert into public.book_authors (book_id, author_id, position) values (v_book, v_id, v_pos) on conflict do nothing;
  end loop;
  foreach v_name in array coalesce(p_genres, '{}') loop
    continue when btrim(v_name) = '';
    insert into public.genres as g (name) values (btrim(v_name)) on conflict (lower(name)) do update set name = g.name returning id into v_id;
    insert into public.book_genres (book_id, genre_id) values (v_book, v_id) on conflict do nothing;
  end loop;
  insert into public.editions (book_id, isbn13, publisher, published_year, page_count, format, cover_url, source)
  values (v_book, p_isbn, nullif(btrim(p_publisher), ''), p_year, p_pages, p_format, p_cover, p_source);
  if p_wishlist then perform public.add_to_wishlist(v_book); end if;
  return v_book;
end $$;

-- Corrige un ejemplar y su compra a la vez.
create function update_copy(
  p_id uuid, p_edition uuid, p_acquisition public.acquisition_kind, p_condition public.book_condition, p_date date,
  p_store uuid, p_price integer, p_shipping integer
) returns void language plpgsql set search_path = '' as $$
begin
  update public.library set edition_id = p_edition, acquisition = p_acquisition, condition = p_condition, acquired_on = p_date where id = p_id;
  if not found then raise exception 'El ejemplar no existe'; end if;
  if p_acquisition = 'purchase' then
    insert into public.purchases (library_id, store_id, price_clp, shipping_clp, purchased_on)
    values (p_id, p_store, p_price, p_shipping, p_date)
    on conflict (library_id) do update set store_id = excluded.store_id, price_clp = excluded.price_clp,
      shipping_clp = excluded.shipping_clp, purchased_on = excluded.purchased_on;
  else
    delete from public.purchases where library_id = p_id;
  end if;
end $$;

-- Perfil, preferencias, metas del año y presupuesto del mes.
create function save_setup(
  p_name text, p_comuna text, p_theme text, p_auto_alert boolean, p_books integer, p_pages integer, p_budget integer
) returns void language plpgsql set search_path = '' as $$
declare v_today date := public.today_chile();
begin
  insert into public.profiles (name) values (btrim(p_name)) on conflict (user_id) do update set name = excluded.name;
  insert into public.settings (comuna, theme, auto_alert, onboarded_at) values (btrim(p_comuna), p_theme, p_auto_alert, now())
  on conflict (user_id) do update set comuna = excluded.comuna, theme = excluded.theme, auto_alert = excluded.auto_alert,
    onboarded_at = coalesce(public.settings.onboarded_at, excluded.onboarded_at);
  insert into public.reading_goals (year, books, pages) values (extract(year from v_today)::smallint, p_books, p_pages)
  on conflict (user_id, year) do update set books = excluded.books, pages = excluded.pages;
  insert into public.budgets (month, amount_clp) values (date_trunc('month', v_today)::date, p_budget)
  on conflict (user_id, month) do update set amount_clp = excluded.amount_clp;
end $$;

-- Corrección: retomar un libro abandonado continúa la misma lectura y no cuenta sus páginas dos veces.
create or replace function save_progress(p_edition uuid, p_page integer, p_status public.reading_status, p_date date default null)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_edition public.editions; r public.reading_progress;
  v_day date := coalesce(p_date, public.today_chile()); v_page integer;
begin
  select * into v_edition from public.editions where id = p_edition;
  if v_edition.id is null then raise exception 'La edición no existe'; end if;
  if v_edition.page_count is null then raise exception 'Registra primero las páginas de la edición'; end if;

  select * into r from public.reading_progress
  where book_id = v_edition.book_id and user_id = auth.uid() and status <> 'read'
  order by created_at desc limit 1 for update;
  if r.id is null then
    insert into public.reading_progress (book_id, edition_id, total_pages)
    values (v_edition.book_id, p_edition, v_edition.page_count) returning * into r;
  end if;

  v_page := case when p_status = 'read' then r.total_pages else p_page end;
  if v_page is null or v_page < 0 or v_page > r.total_pages then
    raise exception 'La página debe estar entre 0 y %', r.total_pages;
  end if;
  if v_page <> r.current_page then
    insert into public.reading_history (reading_id, read_on, from_page, to_page) values (r.id, v_day, r.current_page, v_page);
  end if;
  update public.reading_progress set
    status = p_status, current_page = v_page,
    started_on = case when p_status = 'want_to_read' then started_on else coalesce(started_on, v_day) end,
    finished_on = case when p_status = 'read' then v_day end
  where id = r.id;
  return r.id;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

commit;
