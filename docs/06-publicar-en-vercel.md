# Publicar Arcanum en Vercel

Al terminar, Arcanum se abre desde el celular o cualquier computador, con tu correo y contraseña. Los datos siguen en Supabase. El plan gratuito **Hobby** de Vercel es para uso personal, no comercial.

La dirección es pública: cualquiera que la conozca verá la pantalla de entrada, pero no tus datos. Los protegen el registro cerrado y las reglas de la base, que solo atienden a tu cuenta.

## 1. Subir el código a GitHub

1. En <https://github.com/new>, crea un repositorio llamado `arcanum`. Márcalo como **Private** y no agregues README, licencia ni `.gitignore`.
2. En una terminal, dentro de la carpeta del proyecto, ejecuta esto con tu usuario de GitHub:

   ```powershell
   git remote add origin https://github.com/TU-USUARIO/arcanum.git
   git push -u origin main
   ```

   La primera vez se abre el navegador para que inicies sesión.

Tus claves no se suben: están en `.env.local`, que Git ignora.

## 2. Crear el proyecto en Vercel

1. En <https://vercel.com/new>, entra con GitHub y autoriza solo el repositorio `arcanum`.
2. Impórtalo. Vercel lee la configuración desde `vercel.json`, así que no cambies los comandos.
3. En **Environment Variables**, agrega estas dos, con los mismos valores de tu `.env.local`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
4. Presiona **Deploy**. Al terminar, copia la dirección, parecida a `https://arcanum-xxxx.vercel.app`.

Nunca agregues ahí la clave **secret** ni **service_role**: todo lo que empieza con `VITE_` queda visible en el navegador.

No instales la integración de Supabase que ofrece Vercel. Arcanum no la necesita, y copia claves secretas de tu base en Vercel.

Si **Deployments** queda vacío, Vercel no inició ninguna publicación: usa **⋯ > Create Deployment** con la rama `main`.

## 3. Avisar a Supabase

En **Authentication > URL Configuration**:

1. Cambia **Site URL** por la dirección de Vercel.
2. Agrega `https://TU-DIRECCION.vercel.app/reset` a **Redirect URLs**. Deja las que ya están, para seguir usando Arcanum en tu computador.

Sin esto, el correo para recuperar la contraseña no abre la aplicación publicada.

Si usas Google Books, agrega también `https://TU-DIRECCION.vercel.app/*` a los sitios permitidos de esa clave y `VITE_GOOGLE_BOOKS_KEY` a las variables de Vercel.

## 4. Comprobar

1. Abre la dirección en el celular, con los datos móviles: debe pedir correo y contraseña.
2. Entra y abre un libro. Recarga esa página: debe volver al mismo libro.
3. Abre la dirección en una ventana de incógnito: debe quedarse en la entrada.

## Publicar cambios

Cada `git push` a `main` publica una versión nueva. Si agregas una variable, vuelve a publicar desde **Deployments > Redeploy**. Las migraciones y las funciones de Supabase se siguen actualizando a mano.

## Si algo falla

- **«Falta configurar Supabase» o pantalla sin entrada:** falta una variable o tiene un error. Corrígela y vuelve a publicar.
- **Vercel bloquea la publicación por el autor del commit:** el correo de Git no coincide con tu cuenta. Agrégalo en GitHub, en **Settings > Emails**.
- **GitHub rechaza la subida por privacidad del correo:** en esa misma página, desactiva **Block command line pushes that expose my email**. El repositorio es privado, así que solo tú lo ves.
