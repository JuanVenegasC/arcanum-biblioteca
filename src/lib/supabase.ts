import { createClient } from '@supabase/supabase-js';
import { DEMO, SUPABASE_KEY, SUPABASE_URL } from './env.ts';

/** null en la demostración o si falta .env.local. Solo usa la clave pública; protegen los datos las reglas de la base. */
export const supabase = !DEMO && SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
export const db = () => {
  if (!supabase) throw new Error('Falta configurar Supabase en .env.local');
  return supabase;
};
