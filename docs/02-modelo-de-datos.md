# Arcanum: modelo de datos

El esquema está en [la migración inicial](../supabase/migrations/20261226000000_esquema_inicial.sql). Reemplaza al de la versión Next.js, que nunca se conectó desde esta carpeta.

![Modelo de datos de Arcanum](modelo-de-datos.svg)

Para verlo en grande, abre [modelo-de-datos.svg](modelo-de-datos.svg) en el navegador. El diagrama muestra las columnas principales; se omiten `id`, algunas fechas internas y `user_id` en las tablas personales.

Los avisos también apuntan a la oferta y al libro. Esas dos líneas no se dibujan para que el diagrama se lea mejor.

## Decisiones importantes

- **Obra, edición, oferta, ejemplar y compra** son tablas distintas. La edición se identifica por ISBN-13 cuando existe.
- **Precios en pesos enteros.** Despacho vacío significa desconocido, y entonces el total también queda vacío.
- **Avances por fecha:** cada mes y año suma solo las páginas leídas en ese período.
- **Todo o nada:** `add_to_wishlist`, `create_book`, `register_purchase`, `update_copy`, `save_progress`, `save_setup`, `update_book`, `save_edition`, `delete_book`, `add_work`, `save_work`, `edit_series`, `add_volumes` y `record_prices` hacen todos sus cambios o ninguno.
- **Series:** cada tomo es un libro con su tipo (libro, manga o cómic), su serie y su número, así que tiene sus propias ediciones, precios y lecturas. `series` guarda el nombre y el total de tomos, y se borra sola al quedar vacía. Los mangas y cómics leídos suman páginas a la meta anual, pero no libros. El diagrama es anterior y no la incluye.
- **Un aviso por cambio de precio**, aunque coincidan varias alertas.
- **Acceso:** solo la cuenta registrada en `app_owner`. Los datos personales, además, pertenecen a cada usuario.
