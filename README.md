# Arcanum

Tu biblioteca personal, con aspecto de biblioteca secreta. Lleva los libros, mangas y cómics que tienes y los que quieres, y compara sus precios en librerías de Chile.

Cada persona instala su propia copia, con su base de datos y una sola cuenta. No hay un servidor compartido: tus datos quedan en tu proyecto de Supabase.

## Qué hace

- Wishlist, biblioteca, colecciones y series por tomos.
- Agrega libros buscando por nombre o ISBN, o pegando el enlace de una tienda.
- Compara precios nuevos y usados por separado, con historial y revisión diaria.
- Avisa dentro de la aplicación cuando baja un precio.
- Registra lecturas, avance por páginas, compras, metas y presupuesto.
- Importa y exporta en Excel y CSV.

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
