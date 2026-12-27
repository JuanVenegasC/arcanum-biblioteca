# Arcanum: requisitos y acuerdos

Fecha: 26-12-2026. Estado: fase 1 (diseño) construida. Fase 2 (login y base de datos) construida. Fase 3 (búsqueda de libros, edición de fichas y portadas) y fase 5 (comparador de precios) construidas, igual que las series de manga y cómics. Falta [publicarla en Vercel](06-publicar-en-vercel.md). Los pasos para activarlas en Supabase están en [la guía](03-conectar-supabase.md).

## Acordado

| Tema | Decisión |
|---|---|
| Uso | Personal, una sola cuenta, registro cerrado |
| Funcionamiento | En la nube con login; computador, tablet y celular |
| Tecnología | React + Vite + TypeScript, Tailwind, React Router, TanStack Query; Supabase (base, login, funciones); Vercel. La versión Next.js quedó en la etiqueta de Git `base-nextjs` |
| Costo mensual | Objetivo $0; confirmar los límites de los planes antes de contratar |
| Meta anual | En libros y en páginas |
| Avances de lectura | Se guardan por fecha, para contar bien las páginas de cada mes y año |
| Presupuesto | Incluye el despacho |
| Datos de libros | Google Books y Open Library, solo en español, con registro manual |
| Clave secreta de Supabase | Solo en el servidor, para la tarea diaria de precios. Nunca en la interfaz |
| Despacho | Comuna configurable dentro de la app |
| Precios sin fuente autorizada | Registro manual |
| Actualización | Una vez al día, más un botón manual |
| Alertas | Solo dentro de la aplicación |

## Reglas de negocio

1. Una **obra** tiene varias **ediciones**, identificadas por ISBN-13 cuando existe.
2. La **condición** (nuevo o usado) pertenece a la oferta. Nuevos y usados se muestran siempre separados.
3. Un despacho desconocido se muestra como "por confirmar". Nunca se considera $0 ni se inventa un total.
4. Wishlist, posesión y estado de lectura son independientes.
5. Al registrar una compra, en una sola operación: sale de la wishlist, entra en la biblioteca, se detienen sus alertas y se guardan precio, tienda y fecha.
6. El progreso es `páginas leídas / páginas totales × 100`, con un máximo de 100 %, sobre la edición que se está leyendo.
7. Una relectura es un registro nuevo y no borra la anterior.
8. Si una tienda falla, se conserva su último precio con la fecha y se indica que está desactualizado.

## Reglas de las alertas

Se compara el precio del libro sin despacho, por condición. El último precio y el de referencia son mínimos entre tiendas.

| Tipo | Se activa cuando |
|---|---|
| Cualquier baja | El mejor precio es menor que el de la revisión anterior |
| Porcentaje | Baja al menos ese porcentaje respecto del precio al activar la alerta |
| Precio objetivo | El mejor precio pasa a ser igual o menor que el objetivo |

Las ofertas sin stock no activan alertas.

## Fuentes de datos

Aprobado el 26-12-2026. Se revisaron `robots.txt`, términos (búsqueda de cláusulas sobre automatización y uso) y catálogos públicos. No es una revisión legal: que un sitio no lo prohíba no equivale a un permiso.

| Librería | Qué se encontró | Modo propuesto |
|---|---|---|
| Feria Chilena del Libro | API pública de catálogo (solo de servidor a servidor), con ISBN, autor, editorial, páginas, encuadernación, precio y stock | Automático |
| Catalonia | API pública con precio y stock, sin ISBN | Semiautomático: vincular cada libro una vez |
| Buscalibre | Sin cláusula en contra; `robots.txt` permite las fichas y bloquea búsquedas | Desde el enlace que se pegue, una vez al día |
| Antártica | Sin cláusula en contra; `robots.txt` permite el acceso general y bloquea a los bots de IA | Desde el enlace que se pegue, una vez al día. Su buscador (`/catalogsearch/`) está prohibido en `robots.txt`, así que no se consulta |
| Dame Mi Manga | API pública de WooCommerce. Su `robots.txt` no bloquea el catálogo y sus términos no prohíben consultarlo (revisado el 27-12-2026) | Automática por ISBN, solo para mangas y cómics |
| Nube Cómics, Bazar Historias, Bazinga, Ash Comics, Porcino Mangas | API pública de WooCommerce, sin prohibiciones en `robots.txt` ni en sus términos (las que los publican). Porcino y Ash no publican ISBN | Se buscan solas, para mangas y cómics |
| Ramen Manga, Mangafans, Comarca del Hobby, Club del Goblin, Encuadro, Todocomics, Piedra Bruja | Shopify, sin prohibiciones. Frenan las fichas seguidas, así que se lee la lista de sugerencias de su buscador, sin ISBN | Se buscan solas, para mangas y cómics |
| Panini, NeoTokyo, Akibara, Shazam, Universo 6 | `robots.txt` prohíbe el buscador o la API, pero no las fichas | Desde el enlace que se pegue |
| Kodoku, Banana Manga Store, Comixstore | Sus términos prohíben extraer datos o piden consentimiento escrito | Manual hasta tener permiso |
| Crazy All Comics | `robots.txt` prohíbe su buscador y sus fichas no traen el precio en un formato legible | Manual |
| Contrapunto, Ditelibros | Shopify. Su `robots.txt` declara consultables las fichas públicas y no prohíbe el buscador (revisado el 27-12-2026) | Automática: una sola consulta por búsqueda, y se detiene si la tienda pide esperar (lo hace por 60 segundos). Los libros vinculados se revisan una vez al día |
| Ático Libros | Igual, y sus términos exigen consentimiento escrito para explotar el contenido | Manual hasta tener permiso ([correos](05-correos-permiso.md)) |
| Qué Leo | No se pudo confirmar su sitio | Manual |

Fichas de libros, en orden: Open Library, Google Books (requiere clave gratuita) y Feria Chilena, útil para ediciones que circulan en Chile. Siempre con edición a mano.

Todo conector debe respetar `robots.txt`, identificarse, espaciar sus consultas, consultar solo los libros de la wishlist y detenerse si el sitio lo rechaza.

## Pendientes

- Definir la comuna y el presupuesto mensual reales.
