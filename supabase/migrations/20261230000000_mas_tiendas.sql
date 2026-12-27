-- Contrapunto y Ditelibros permiten leer sus páginas públicas: los libros vinculados se revisan junto a los demás.
update public.stores set mode = 'semi_automatic' where slug in ('contrapunto', 'ditelibros');
