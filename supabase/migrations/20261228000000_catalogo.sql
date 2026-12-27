-- Arcanum, fase 3: edición de fichas y portadas propias. Ejecutar una sola vez, después de las dos migraciones anteriores.
begin;

-- Corrige la obra y reemplaza sus autores y géneros.
create function update_book(p_id uuid, p_title text, p_authors text[], p_genres text[], p_synopsis text) returns void
language plpgsql set search_path = '' as $$
declare v_id uuid; v_name text; v_pos smallint := 0;
begin
  update public.books set title = btrim(p_title), synopsis = nullif(btrim(p_synopsis), '') where id = p_id;
  if not found then raise exception 'El libro no existe'; end if;
  delete from public.book_authors where book_id = p_id;
  delete from public.book_genres where book_id = p_id;
  foreach v_name in array coalesce(p_authors, '{}') loop
    continue when btrim(v_name) = '';
    v_pos := v_pos + 1;
    insert into public.authors as a (name) values (btrim(v_name)) on conflict (lower(name)) do update set name = excluded.name returning id into v_id;
    insert into public.book_authors (book_id, author_id, position) values (p_id, v_id, v_pos) on conflict do nothing;
  end loop;
  foreach v_name in array coalesce(p_genres, '{}') loop
    continue when btrim(v_name) = '';
    insert into public.genres as g (name) values (btrim(v_name)) on conflict (lower(name)) do update set name = excluded.name returning id into v_id;
    insert into public.book_genres (book_id, genre_id) values (p_id, v_id) on conflict do nothing;
  end loop;
end $$;

-- Crea una edición (p_id null) o corrige una existente. Las lecturas abiertas adoptan el nuevo total de páginas.
create function save_edition(
  p_id uuid, p_book uuid, p_isbn text, p_publisher text, p_year integer, p_pages integer, p_format public.book_format, p_cover text, p_source text
) returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if v_id is null then
    insert into public.editions (book_id, isbn13, publisher, published_year, page_count, format, cover_url, source)
    values (p_book, p_isbn, nullif(btrim(p_publisher), ''), p_year, p_pages, p_format, p_cover, p_source) returning id into v_id;
    return v_id;
  end if;
  if exists (select 1 from public.reading_progress where edition_id = v_id and status <> 'read' and (p_pages is null or p_pages < current_page)) then
    raise exception 'Tu lectura ya va más adelante que ese total de páginas';
  end if;
  update public.editions set isbn13 = p_isbn, publisher = nullif(btrim(p_publisher), ''), published_year = p_year,
    page_count = p_pages, format = p_format, cover_url = p_cover where id = v_id and book_id = p_book;
  if not found then raise exception 'La edición no existe'; end if;
  update public.reading_progress set total_pages = p_pages where edition_id = v_id and status <> 'read';
  return v_id;
end $$;

-- Borra un libro registrado por error. Nunca borra compras, ejemplares ni avances.
create function delete_book(p_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.library l join public.editions e on e.id = l.edition_id where e.book_id = p_id)
    or exists (select 1 from public.reading_history h join public.reading_progress r on r.id = h.reading_id where r.book_id = p_id) then
    raise exception 'No se puede eliminar: tiene ejemplares o avances de lectura';
  end if;
  delete from public.books where id = p_id;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

-- Portadas propias: cualquiera con la dirección exacta ve la imagen; solo la cuenta dueña sube o borra.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 2097152, array['image/jpeg']) on conflict (id) do nothing;
create policy arcanum_covers on storage.objects for all to authenticated
  using (bucket_id = 'covers' and (select public.is_owner())) with check (bucket_id = 'covers' and (select public.is_owner()));

commit;
