-- Arcanum: tiendas de manga y cómics. Ejecutar una sola vez, después de la migración de Dame Mi Manga.
insert into public.stores (slug, name, website, mode) values
  -- Se buscan solas
  ('ramenmanga', 'Ramen Manga', 'https://ramenmanga.cl', 'semi_automatic'),
  ('mangafans', 'Mangafans', 'https://www.mangafans.cl', 'semi_automatic'),
  ('comarca', 'Comarca del Hobby', 'https://comarcadelhobby.cl', 'semi_automatic'),
  ('goblin', 'Club del Goblin', 'https://clubdelgoblin.com', 'semi_automatic'),
  ('encuadro', 'Encuadro Cómics', 'https://encuadrocomics.cl', 'semi_automatic'),
  ('todocomics', 'Todocomics', 'https://todocomics.cl', 'semi_automatic'),
  ('piedrabruja', 'Piedra Bruja', 'https://piedrabruja.cl', 'semi_automatic'),
  ('nubecomics', 'Nube Cómics', 'https://nubecomics.com', 'semi_automatic'),
  ('bazarhistorias', 'Bazar Historias', 'https://bazarhistorias.cl', 'semi_automatic'),
  ('bazinga', 'Bazinga Comics', 'https://bazingacomics.cl', 'semi_automatic'),
  ('ashcomics', 'Ash Comics', 'https://ashcomics.cl', 'semi_automatic'),
  ('porcinomangas', 'Porcino Mangas', 'https://porcinomangas.cl', 'semi_automatic'),
  -- Prohíben usar su buscador: solo se lee la ficha que se pegue
  ('panini', 'Panini Chile', 'https://tiendapanini.cl', 'semi_automatic'),
  ('neotokyo', 'NeoTokyo', 'https://www.neotokyo.cl', 'semi_automatic'),
  ('akibara', 'Akibara', 'https://akibara.cl', 'semi_automatic'),
  ('shazam', 'Shazam Comics', 'https://www.shazamcomics.cl', 'semi_automatic'),
  ('universo6', 'Universo 6', 'https://universo6.cl', 'semi_automatic'),
  -- Sus términos piden permiso, o sus páginas no traen datos legibles
  ('kodoku', 'Kodoku', 'https://kodoku.cl', 'manual'),
  ('bananamanga', 'Banana Manga Store', 'https://www.bananamangastore.cl', 'manual'),
  ('comixstore', 'Comixstore', 'https://comixstore.net', 'manual'),
  ('crazyallcomics', 'Crazy All Comics', 'https://www.crazyallcomics.cl', 'manual');
