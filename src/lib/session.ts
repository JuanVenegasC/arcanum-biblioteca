import { useSyncExternalStore } from 'react';
import { queryClient } from '@/data/store';
import { DEMO } from './env';
import { db, supabase } from './supabase';

export type Auth = 'loading' | 'out' | 'in' | 'unconfigured';
const KEY = 'arcanum-demo';
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(f => f());
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

let auth: Auth = DEMO ? (sessionStorage.getItem(KEY) === '1' ? 'in' : 'out') : supabase ? 'loading' : 'unconfigured';
const setAuth = (value: Auth) => { auth = value; notify(); };
supabase?.auth.onAuthStateChange((_, session) => {
  if (!session) queryClient.clear();
  setAuth(session ? 'in' : 'out');
});
export const useAuth = () => useSyncExternalStore(subscribe, () => auth);

/** Devuelve un mensaje de error, o null si la cuenta puede entrar. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await db().auth.signInWithPassword({ email, password });
  if (error) return error.code === 'invalid_credentials' ? 'El correo o la contraseña no coinciden.'
    : error.code === 'email_not_confirmed' ? 'Falta confirmar este correo en Supabase.'
    : error.status === 429 ? 'Demasiados intentos. Espera unos minutos.' : 'No se pudo conectar. Revisa tu internet e intenta otra vez.';
  const { data, error: denied } = await db().rpc('is_owner');
  if (data === true) return null;
  await db().auth.signOut({ scope: 'local' });
  return denied ? 'No se pudo comprobar tu acceso. Intenta otra vez.' : 'Esta cuenta no está autorizada. Si es la tuya, completa el paso 3 de la guía de Supabase.';
}
export function enterDemo() { sessionStorage.setItem(KEY, '1'); setAuth('in'); }
export async function signOut() {
  if (DEMO) { sessionStorage.removeItem(KEY); setAuth('out'); return; }
  await db().auth.signOut({ scope: 'local' });
}

export type Theme = 'dark' | 'light';
const current = () => document.documentElement.dataset.theme as Theme;
export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('arcanum-tema', theme); } catch { /* almacenamiento bloqueado: dura hasta recargar */ }
  notify();
}
/** El dispositivo pide menos movimiento: la entrada se salta, salvo que se elija verla en Configuración. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ENTRANCE = 'arcanum-entrada';
export const entrance = () => { try { return localStorage.getItem(ENTRANCE) === '1'; } catch { return false; } };
export function setEntrance(on: boolean) {
  try { localStorage.setItem(ENTRANCE, on ? '1' : '0'); } catch { /* almacenamiento bloqueado: sigue la preferencia del dispositivo */ }
  notify();
}
export const useEntrance = () => useSyncExternalStore(subscribe, entrance);
export const useTheme = () => useSyncExternalStore(subscribe, current);
