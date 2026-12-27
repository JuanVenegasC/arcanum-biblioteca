/** Portadas propias, guardadas en Supabase Storage. */
import { DEMO } from '@/lib/env';
import { db } from '@/lib/supabase';

const BUCKET = 'covers';
/** Reduce la imagen a un máximo de 1000 px de alto y la convierte en JPEG. */
async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file), k = Math.min(1, 1000 / image.height, 1000 / image.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * k); canvas.height = Math.round(image.height * k);
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error('No se pudo leer la imagen')), 'image/jpeg', .85));
}
export async function uploadCover(file: Blob): Promise<string> {
  const image = await shrink(file);
  if (DEMO) return URL.createObjectURL(image);
  const path = `${crypto.randomUUID()}.jpg`, { error } = await db().storage.from(BUCKET).upload(path, image, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
/** Borra una portada propia que ya no se usa. Si falla, solo queda un archivo sin uso. */
export async function discardCover(url: string | null | undefined) {
  const path = url?.split(`/object/public/${BUCKET}/`)[1];
  if (!DEMO && path) await db().storage.from(BUCKET).remove([path]);
}
