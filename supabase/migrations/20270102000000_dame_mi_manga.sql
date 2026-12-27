-- Arcanum: Dame Mi Manga. Ejecutar una sola vez, después de la migración de series.
begin;

insert into public.stores (slug, name, website, mode) values ('damemimanga', 'Dame Mi Manga', 'https://damemimanga.cl', 'automatic');

-- Como antes, y además los mangas y cómics con ISBN se consultan en Dame Mi Manga. Un libro solo se consulta ahí si tiene su enlace guardado.
create or replace function public.price_targets(p_book uuid, p_minutes integer) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) - 'last' order by t.last nulls first), '[]') from (
    select x.*, c.checked_at as last from (
      select e.id as edition, e.isbn13 as isbn, s.id as store, s.slug, null::text as url
      from public.editions e join public.books b on b.id = e.book_id cross join public.stores s
      where (s.slug = 'feria' or (s.slug = 'damemimanga' and b.kind <> 'book')) and s.enabled and e.isbn13 is not null
        and e.book_id in (select book_id from public.wishlist) and (p_book is null or e.book_id = p_book)
      union
      select e.id, e.isbn13, s.id, s.slug, o.url
      from public.offers o join public.editions e on e.id = o.edition_id join public.books b on b.id = e.book_id join public.stores s on s.id = o.store_id
      where (s.mode = 'semi_automatic' or (s.slug = 'damemimanga' and (b.kind = 'book' or e.isbn13 is null))) and s.slug <> 'feria' and s.enabled and o.url is not null
        and e.book_id in (select book_id from public.wishlist) and (p_book is null or e.book_id = p_book)
    ) x left join public.price_checks c on c.edition_id = x.edition and c.store_id = x.store
    where c.checked_at is null or c.checked_at < now() - make_interval(mins => p_minutes)
  ) t
$$;

commit;
