-- Arcanum: esquema inicial para Supabase. Ejecutar una sola vez en un proyecto nuevo.
-- Se prueba con tests/database.test.mjs.
begin;

create type book_format as enum ('hardcover', 'paperback', 'pocket', 'unknown');
create type book_condition as enum ('new', 'used');
create type reading_status as enum ('want_to_read', 'reading', 'read', 'paused', 'abandoned');
create type update_mode as enum ('automatic', 'semi_automatic', 'manual');
create type alert_kind as enum ('any_drop', 'percent_drop', 'target_price');
create type acquisition_kind as enum ('purchase', 'gift', 'other');

create function is_valid_isbn13(value text) returns boolean
language sql immutable strict set search_path = '' as $$
  select case when value ~ '^97[89][0-9]{10}$' then (
    select sum(substr(value, i, 1)::int * case when i % 2 = 0 then 3 else 1 end) % 10 = 0
    from generate_series(1, 13) as i
  ) else false end
$$;

create function today_chile() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Santiago')::date $$;

create function touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;

-- Única cuenta autorizada. Solo se escribe desde el panel de Supabase.
create table app_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users (id)
);
create function is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_owner where user_id = auth.uid())
$$;

------------------------------------------------------------ Catálogo
create table books (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  synopsis text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table authors (id uuid primary key default gen_random_uuid(), name text not null check (btrim(name) <> ''));
create unique index authors_name on authors (lower(name));
create table genres (id uuid primary key default gen_random_uuid(), name text not null check (btrim(name) <> ''));
create unique index genres_name on genres (lower(name));
create table book_authors (
  book_id uuid not null references books (id) on delete cascade,
  author_id uuid not null references authors (id),
  position smallint not null default 1,
  primary key (book_id, author_id)
);
create index on book_authors (author_id);
create table book_genres (
  book_id uuid not null references books (id) on delete cascade,
  genre_id uuid not null references genres (id),
  primary key (book_id, genre_id)
);
create index on book_genres (genre_id);

create table editions (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books (id) on delete cascade,
  isbn13 text unique check (is_valid_isbn13(isbn13)),       -- null: ediciones antiguas sin ISBN
  publisher text,
  published_year smallint check (published_year between 1400 and 2200),
  language text not null default 'es',
  page_count integer check (page_count > 0),
  format book_format not null default 'unknown',
  cover_url text check (cover_url ~ '^https://'),
  source text not null default 'manual',                     -- de dónde salió la ficha
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, book_id)
);
create index on editions (book_id);

create table stores (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  website text check (website ~ '^https://'),
  mode update_mode not null default 'manual',
  enabled boolean not null default true
);

create table offers (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references editions (id) on delete cascade,
  store_id uuid not null references stores (id),
  condition book_condition not null,
  url text not null check (url ~ '^https://'),
  price_clp integer not null check (price_clp > 0),
  list_price_clp integer check (list_price_clp > 0),
  shipping_clp integer check (shipping_clp >= 0),            -- null = desconocido, 0 = gratis
  total_clp integer generated always as (price_clp + shipping_clp) stored,
  in_stock boolean,                                          -- null = desconocido
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (edition_id, store_id, condition, url)
);
create index on offers (store_id);

create table price_history (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references offers (id) on delete cascade,
  price_clp integer not null,
  shipping_clp integer,
  in_stock boolean,
  observed_at timestamptz not null
);
create index on price_history (offer_id, observed_at desc);

create function record_price_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or (new.price_clp, new.shipping_clp, new.in_stock)
     is distinct from (old.price_clp, old.shipping_clp, old.in_stock) then
    insert into public.price_history (offer_id, price_clp, shipping_clp, in_stock, observed_at)
    values (new.id, new.price_clp, new.shipping_clp, new.in_stock, new.checked_at);
  end if;
  return new;
end $$;
create trigger offers_history after insert or update on offers for each row execute function record_price_change();

create table sync_logs (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores (id),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  offers_updated integer not null default 0,
  error text
);
create index on sync_logs (store_id, started_at desc);

------------------------------------------------------------ Datos personales
create table profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  updated_at timestamptz not null default now()
);
create table settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  comuna text not null default '',
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  hidden_sections text[] not null default '{}',
  onboarded_at timestamptz,
  updated_at timestamptz not null default now()
);
create table reading_goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  year smallint not null,
  books integer not null check (books > 0),
  pages integer not null check (pages > 0),
  primary key (user_id, year)
);
create table budgets (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount_clp integer not null check (amount_clp >= 0),
  primary key (user_id, month)
);

create table wishlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id uuid not null references books (id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (user_id, book_id)
);
create index on wishlist (book_id);

create table price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wishlist_id uuid not null references wishlist (id) on delete cascade,
  kind alert_kind not null,
  condition book_condition not null default 'new',
  percent numeric(5, 2),
  target_clp integer,
  reference_clp integer check (reference_clp > 0),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (wishlist_id, kind, condition),
  check (case kind
    when 'any_drop' then percent is null and target_clp is null
    when 'percent_drop' then percent is not null and percent > 0 and percent < 100
      and reference_clp is not null and target_clp is null
    when 'target_price' then target_clp is not null and target_clp > 0 and percent is null
  end)
);
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id uuid not null references books (id) on delete cascade,
  offer_id uuid not null references offers (id) on delete cascade,
  history_id uuid not null references price_history (id) on delete cascade,
  kind alert_kind not null,
  old_price_clp integer not null,
  new_price_clp integer not null check (new_price_clp < old_price_clp),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, history_id)                               -- un solo aviso por cambio de precio
);
create index on notifications (user_id, created_at desc);

create table library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  edition_id uuid not null references editions (id),
  acquisition acquisition_kind not null,
  condition book_condition not null,
  acquired_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on library (edition_id);
create table purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  library_id uuid not null unique references library (id) on delete cascade,
  store_id uuid not null references stores (id),
  price_clp integer not null check (price_clp >= 0),
  shipping_clp integer check (shipping_clp >= 0),            -- null = no se sabe
  paid_clp integer generated always as (price_clp + coalesce(shipping_clp, 0)) stored,
  purchased_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on purchases (user_id, purchased_on);
create index on purchases (store_id);

create table collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  unique (user_id, name)
);
create table collection_books (
  collection_id uuid not null references collections (id) on delete cascade,
  book_id uuid not null references books (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (collection_id, book_id)
);
create index on collection_books (book_id);

-- Una fila por lectura; una relectura es otra fila.
create table reading_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id uuid not null references books (id) on delete cascade,
  edition_id uuid not null,
  status reading_status not null default 'want_to_read',
  current_page integer not null default 0 check (current_page >= 0),
  total_pages integer not null check (total_pages > 0),
  started_on date,
  finished_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (edition_id, book_id) references editions (id, book_id),
  check (current_page <= total_pages),
  check ((status = 'read') = (finished_on is not null)),
  check (finished_on is null or started_on is null or finished_on >= started_on)
);
create unique index one_open_reading on reading_progress (user_id, book_id) where status in ('want_to_read', 'reading', 'paused');
create index on reading_progress (edition_id, book_id);

-- Cada avance. Las páginas de un período son la suma de (to_page - from_page).
create table reading_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reading_id uuid not null references reading_progress (id) on delete cascade,
  read_on date not null,
  from_page integer not null check (from_page >= 0),
  to_page integer not null check (to_page >= 0),
  created_at timestamptz not null default now(),
  check (from_page <> to_page)
);
create index on reading_history (user_id, read_on);
create index on reading_history (reading_id);

------------------------------------------------------------ Operaciones atómicas
-- Compra: entra en la biblioteca, sale de la wishlist y se borran sus alertas, todo o nada.
create function register_purchase(
  p_edition uuid, p_store uuid, p_condition public.book_condition, p_price integer, p_shipping integer, p_date date
) returns uuid language plpgsql set search_path = '' as $$
declare v_book uuid; v_item uuid;
begin
  select book_id into v_book from public.editions where id = p_edition;
  if v_book is null then raise exception 'La edición no existe'; end if;
  insert into public.library (edition_id, acquisition, condition, acquired_on)
  values (p_edition, 'purchase', p_condition, p_date) returning id into v_item;
  insert into public.purchases (library_id, store_id, price_clp, shipping_clp, purchased_on)
  values (v_item, p_store, p_price, p_shipping, p_date);
  delete from public.wishlist where book_id = v_book and user_id = auth.uid();
  return v_item;
end $$;

-- Avance: actualiza la lectura abierta (o crea una) y anota la diferencia de páginas.
create function save_progress(p_edition uuid, p_page integer, p_status public.reading_status, p_date date default null)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_edition public.editions; r public.reading_progress;
  v_day date := coalesce(p_date, public.today_chile()); v_page integer;
begin
  select * into v_edition from public.editions where id = p_edition;
  if v_edition.id is null then raise exception 'La edición no existe'; end if;
  if v_edition.page_count is null then raise exception 'Registra primero las páginas de la edición'; end if;

  select * into r from public.reading_progress
  where book_id = v_edition.book_id and user_id = auth.uid() and status in ('want_to_read', 'reading', 'paused') for update;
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

------------------------------------------------------------ Seguridad
do $$
declare t text;
begin
  foreach t in array array['books', 'editions', 'offers', 'profiles', 'settings', 'library', 'purchases', 'reading_progress'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
  -- Catálogo: solo la cuenta dueña.
  foreach t in array array['books', 'authors', 'genres', 'book_authors', 'book_genres', 'editions', 'stores', 'offers', 'price_history', 'sync_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_only on public.%I for all to authenticated
      using ((select public.is_owner())) with check ((select public.is_owner()))', t);
  end loop;
  -- Datos personales: la cuenta dueña y solo sus propias filas.
  foreach t in array array['profiles', 'settings', 'reading_goals', 'budgets', 'wishlist', 'price_alerts', 'notifications', 'library',
    'purchases', 'collections', 'collection_books', 'reading_progress', 'reading_history'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_rows on public.%I for all to authenticated
      using ((select public.is_owner()) and user_id = (select auth.uid()))
      with check ((select public.is_owner()) and user_id = (select auth.uid()))', t);
  end loop;
end $$;
alter table app_owner enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
revoke all on app_owner from authenticated;
grant execute on all functions in schema public to authenticated, service_role;

------------------------------------------------------------ Librerías
insert into stores (slug, name, website, mode) values
  ('feria', 'Feria Chilena del Libro', 'https://feriachilenadellibro.cl', 'automatic'),
  ('catalonia', 'Catalonia', 'https://www.catalonia.cl', 'semi_automatic'),
  ('buscalibre', 'Buscalibre', 'https://www.buscalibre.cl', 'manual'),
  ('antartica', 'Antártica', 'https://www.antartica.cl', 'manual'),
  ('contrapunto', 'Contrapunto', 'https://contrapunto.cl', 'manual'),
  ('atico', 'Ático Libros', 'https://aticolibros.cl', 'manual'),
  ('ditelibros', 'Ditelibros', 'https://ditelibros.cl', 'manual'),
  ('queleo', 'Qué Leo', null, 'manual');

commit;
