const env = import.meta.env as Record<string, string | undefined> | undefined;
/** Modo demostración: `npm run demo`. También es el modo de las pruebas, que corren sin Vite. */
export const DEMO = env === undefined || env.MODE === 'demo';
export const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL as string | undefined;
export const SUPABASE_KEY = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

const chile = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' });
/** Fecha y hora de Chile como AAAA-MM-DDTHH:MM. */
export const inChile = (value: string | Date) => chile.format(new Date(value)).replace(' ', 'T');
/** La demostración usa una fecha fija para que sus datos sean coherentes. */
export const TODAY = DEMO ? '2026-12-26' : inChile(new Date()).slice(0, 10);
