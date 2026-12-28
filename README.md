# Arcanum

![El armario de la entrada, con las puertas abiertas a la biblioteca](docs/img/entrada.png)

Tu biblioteca personal, con aspecto de biblioteca secreta. Lleva los libros, mangas y cómics que tienes y los que quieres, y compara sus precios en librerías de Chile.

Cada persona instala su propia copia, con su base de datos y una sola cuenta. No hay un servidor compartido: tus datos quedan en tu proyecto de Supabase.

## Qué hace

- Wishlist, biblioteca, colecciones y series por tomos.
- Agrega libros buscando por nombre o ISBN, o pegando el enlace de una tienda.
- Compara precios nuevos y usados por separado, con historial y revisión diaria.
- Avisa dentro de la aplicación cuando baja un precio.
- Registra lecturas, avance por páginas, compras, metas y presupuesto.
- Importa y exporta en Excel y CSV.

## Cómo se ve

Las capturas son de la demostración: los precios, compras y lecturas son ficticios.

| Inicio | Mi biblioteca |
|---|---|
| ![Inicio, con la lectura en curso](docs/img/inicio.png) | ![Estantes con los ejemplares](docs/img/biblioteca.png) |

| Precios de un libro | En el celular |
|---|---|
| ![Ofertas de un libro en varias tiendas](docs/img/precios.png) | <img src="docs/img/celular.png" alt="Inicio en un celular" width="260"> |

## Cómo se usa

1. **Agrega un libro.** Busca por título, autor o ISBN, o pega el enlace de una tienda compatible para completar sus datos y su precio. Los tomos de una serie se pueden agregar juntos.
2. **Compara.** En la ficha, la pestaña **Precios** busca el libro en las tiendas que lo permiten. Lo que falte se agrega con su enlace o a mano.
3. **Espera una baja.** Crea una alerta por cualquier baja, por porcentaje o por un precio objetivo.
4. **Registra la compra.** El libro sale de la wishlist, entra en la biblioteca y sus alertas se detienen.
5. **Lee.** Anota la página en que vas; Arcanum calcula el avance y las metas del año.

| Sección | Para qué sirve |
|---|---|
| Inicio | Lectura en curso y resumen |
| Wishlist | Lo que quieres conseguir |
| Mi biblioteca | Los ejemplares que tienes |
| Series | Mangas, cómics y sagas: qué tomos tienes y cuáles faltan |
| Mis lecturas | Avance por páginas y relecturas |
| Comparador de precios | Las ofertas de toda la wishlist |
| Alertas | Avisos de bajas |
| Finanzas | Gastos, con despacho, y presupuesto |
| Estadísticas | Libros y páginas por mes |
| Configuración | Metas, tema, revisión diaria y respaldos |

## Probarla sin crear cuentas

Necesitas [Node.js](https://nodejs.org) 22.18 o posterior.

```bash
npm install
npm run demo
```

Abre <http://127.0.0.1:5173>. Los libros y precios de la demostración son ficticios.

## Crear tu propio Arcanum

Funciona con los planes gratuitos de Supabase y Vercel, dentro de sus límites.

1. Copia este repositorio a tu cuenta, con **Fork** o descargándolo.
2. [Conecta Supabase](docs/03-conectar-supabase.md): tablas, tu cuenta, cierre del registro y funciones de precios.
3. Copia `.env.example` como `.env.local`, complétalo y ejecuta `npm run dev`.
4. Si quieres usarla desde el celular, [publícala en Vercel](docs/06-publicar-en-vercel.md).

No te saltes el cierre del registro ni la cuenta autorizada: son lo que protege tus datos.

## Cómo funciona

```mermaid
flowchart LR
  A[Navegador<br>React] -->|correo y contraseña| B[(Supabase<br>base de datos)]
  A -->|buscar o leer un enlace| C[Funciones<br>feria y precios]
  A -->|datos y portadas| E[Open Library]
  C -->|consultas con pausas| D[Tiendas]
  F[Tarea diaria] --> C
  C -->|precios de la wishlist| B
```

- **La aplicación** corre en tu navegador. Vercel solo entrega sus archivos; tus datos no pasan por ahí.
- **La base de datos** guarda todo y solo responde a la cuenta autorizada. Cada tabla tiene su regla de acceso.
- **Las funciones** consultan las tiendas, porque el navegador no puede hacerlo directamente. Revisan `robots.txt` antes de leer.
- **La tarea diaria**, si la activas, revisa cada mañana los libros de la wishlist que tienen ISBN o un enlace guardado.

Cuando llega un precio nuevo, la base lo guarda en el historial y, si cumple una alerta, crea el aviso. Si una tienda falla, se conserva su último precio con la fecha.

Un mismo libro puede tener varias ediciones, reconocidas por su ISBN. Cada precio pertenece a una edición, para no comparar libros distintos.

## Claves

- En la interfaz va solo la clave **publishable** de Supabase, que es pública por diseño. Los datos los protegen las reglas de acceso de la base.
- Nunca pongas la clave `secret` ni `service_role` en `.env.local`, en Vercel ni en el código.
- `.env.local` no se sube a Git. Revísalo antes de publicar tu copia.

## Consultas a las tiendas

Arcanum respeta `robots.txt`, se identifica, hace pausas y se detiene si la tienda lo pide. Las tiendas que no permiten consultas automáticas se anotan a mano. El detalle está en [las fuentes de datos](docs/01-requisitos-y-acuerdos.md#fuentes-de-datos).

Las reglas se revisaron en diciembre de 2026 y pueden cambiar. Quien instala una copia es responsable de su uso: mantén las pausas y no la conviertas en un servicio masivo. Este proyecto no tiene relación con las tiendas que nombra.

## Desarrollo

React, TypeScript, Vite, Tailwind CSS y Supabase.

```bash
npm test
npm run build
```

El [modelo de datos](docs/02-modelo-de-datos.md) explica las tablas. Las funciones de `supabase/functions` se publican desde el panel de Supabase.

## Licencia

[MIT](LICENSE)
