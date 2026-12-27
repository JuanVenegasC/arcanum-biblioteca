# Arcanum: conectar Supabase

Los nombres de los menús pueden variar un poco. No compartas con nadie tu contraseña ni ninguna clave que diga `secret` o `service_role`.

## 1. Crear el proyecto

1. Entra a <https://supabase.com> y crea una cuenta.
2. Crea un proyecto llamado `arcanum` en el plan **Free**. Elige una región de Sudamérica (São Paulo) si aparece.
3. Guarda la contraseña de la base de datos en un gestor de contraseñas.

## 2. Crear las tablas

1. Abre **SQL Editor** y crea una consulta nueva.
2. Pega todo el contenido de [la migración inicial](../supabase/migrations/20261226000000_esquema_inicial.sql) y presiona **Run**. Hazlo una sola vez: si aparece `type "book_format" already exists`, ya estaba aplicada.
3. En otra consulta nueva, haz lo mismo con [la migración de operaciones](../supabase/migrations/20261227000000_operaciones.sql).
4. Repite con [la migración del catálogo](../supabase/migrations/20261228000000_catalogo.sql), que permite editar fichas y subir portadas.
5. Repite con [la migración de precios](../supabase/migrations/20261229000000_precios.sql). Activa por su cuenta las extensiones `pg_cron` y `pg_net`.
6. Repite con [la migración de más tiendas](../supabase/migrations/20261230000000_mas_tiendas.sql), que suma Contrapunto y Ditelibros a la revisión diaria.
7. Repite con [la migración de importación](../supabase/migrations/20261231000000_importar.sql), que permite cargar respaldos y listas desde **Configuración**.
8. Repite con [la migración de series](../supabase/migrations/20270101000000_series.sql), que permite registrar mangas, cómics y series por tomos. Tus libros quedan como «Libro».
9. Repite con [la migración de Dame Mi Manga](../supabase/migrations/20270102000000_dame_mi_manga.sql), que suma esa tienda para mangas y cómics.
10. Repite con [la migración de tiendas de manga](../supabase/migrations/20270103000000_tiendas_de_manga.sql), que suma 21 tiendas de manga y cómics.
11. En **Table Editor** deberías ver las tablas, y `stores` con 30 librerías.

## 3. Crear tu cuenta y cerrar el registro

1. En **Authentication > Users**, crea un usuario con tu correo y una contraseña, marcado como confirmado.
2. En la configuración de **Authentication**, desactiva **Allow new users to sign up**.
3. En **SQL Editor**, ejecuta esto para declararte como única cuenta autorizada:

   ```sql
   insert into public.app_owner (user_id) select id from auth.users;
   ```

   Si da error, hay más de un usuario o la cuenta ya estaba registrada. Para comprobarlo:

   ```sql
   select u.email, o.user_id is not null as autorizada
   from auth.users u left join public.app_owner o on o.user_id = u.id;
   ```

   Debe quedar una sola fila, con `autorizada` en `true`.
4. En **Authentication > URL Configuration**, pon `http://127.0.0.1:5173` como **Site URL** y agrega `http://localhost:5173/reset` y `http://127.0.0.1:5173/reset` a **Redirect URLs**. Sin esto, el correo para recuperar la contraseña no vuelve a Arcanum.

## 4. Conectar la aplicación

1. Copia `.env.example` como `.env.local` en la carpeta del proyecto. Las claves van solo en `.env.local`, que Git ignora; `.env.example` queda en blanco.
2. Completa `VITE_SUPABASE_URL` con la URL del proyecto y `VITE_SUPABASE_PUBLISHABLE_KEY` con la clave **publishable**. Ambas están en la configuración del proyecto.

La clave publishable puede estar en la interfaz: lo que protege los datos son las reglas de acceso de la base.

## 5. Abrir Arcanum

1. En la carpeta del proyecto, ejecuta `npm.cmd run dev` y abre <http://127.0.0.1:5173>.
2. Entra con el correo y la contraseña del paso 3 y completa la configuración inicial.

Para ver la demostración con libros ficticios, sin tocar tus datos, usa `npm.cmd run demo`.

## 6. Activar la búsqueda en Feria Chilena del Libro

La tienda no permite que otra página lea su catálogo desde el navegador, así que la consulta pasa por una función de tu proyecto.

1. En **Edge Functions**, elige crear una función nueva desde el editor del panel.
2. Nómbrala exactamente `feria`, reemplaza el código de ejemplo por todo el contenido de [index.ts](../supabase/functions/feria/index.ts) y publícala.
3. En la configuración de la función, desactiva la verificación de JWT (**Verify JWT**). La función ya comprueba por su cuenta que quien consulta es la cuenta dueña.

Sin este paso, la búsqueda funciona solo con Open Library y avisa que la Feria no respondió.

## 7. Activar el comparador de precios

1. Igual que en el paso anterior, crea una función llamada exactamente `precios` con el contenido de [index.ts](../supabase/functions/precios/index.ts), publícala y desactiva **Verify JWT**. La función solo atiende a la cuenta dueña y a la tarea diaria.
2. No copies ninguna clave secreta: Supabase se la entrega a la función por su cuenta y nunca llega al navegador.
3. En Arcanum, abre **Configuración > Precios** y activa la revisión de cada mañana. Corre cerca de las 6 de la mañana en horario de verano y de las 5 en invierno.

Si algo falla, el motivo aparece en esa misma pantalla, junto a cada librería.

## 8. Google Books (opcional)

1. En <https://console.cloud.google.com>, crea un proyecto y habilita **Books API**.
2. Crea una **clave de API** y restríngela: solo a **Books API** y solo a los sitios `http://127.0.0.1:5173/*` y `http://localhost:5173/*`. Esta clave es visible en el navegador; esas restricciones evitan que otros la usen.
3. Ponla en `.env.local` como `VITE_GOOGLE_BOOKS_KEY` y reinicia Arcanum.

## Límites del plan gratuito (revisados el 26-12-2026)

- 500 MB de base de datos y 1 GB de archivos.
- El proyecto se pausa tras una semana con poca actividad. La revisión diaria de precios ayuda, pero Supabase no lo garantiza.
- No incluye copias de seguridad automáticas. Descarga cada cierto tiempo el **Respaldo en Excel** desde **Configuración**. No incluye los avisos ya recibidos, las metas ni el presupuesto, y las portadas que subiste van solo como enlace.
