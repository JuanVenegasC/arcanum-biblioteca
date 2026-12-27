import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { DEMO } from '@/lib/env';
import { toast } from '@/lib/toast';
import * as demoActions from './actions';
import { api, loadLibrary, type Actions } from './api';
import { demo } from './demo';
import type { Library } from './types';

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: DEMO ? Infinity : 60_000, gcTime: Infinity, retry: 1 } } });
export const LIBRARY_KEY = ['library'], KEY = LIBRARY_KEY;

export const useLibraryQuery = () => useQuery<Library>({ queryKey: KEY, queryFn: DEMO ? () => demo : loadLibrary, ...(DEMO && { initialData: demo }) });
/** Datos ya cargados. Solo se usa dentro de Layout, que espera la primera carga. */
export const useLibrary = (): Library => useLibraryQuery().data!;

export function explain(error: unknown): string {
  const e = error as { code?: string; message?: string };
  if (e.code === '23505') return 'Eso ya está registrado.';
  if (e.code === '23503') return 'No se puede: hay otros datos que dependen de este.';
  if (e.code === '23514') return 'Hay un dato fuera de rango. Revísalo e intenta otra vez.';
  if (e.code === '57014') return 'Tardó demasiado. Divide el archivo en partes más pequeñas.';
  if (e.code === 'P0001') return e.message ?? 'No se pudo guardar.';
  if (e.code === 'PGRST202' || e.code === 'PGRST205') return 'Falta ejecutar la última migración en Supabase.';
  console.error(error);
  return 'No se pudo guardar. Revisa tu conexión e intenta otra vez.';
}

type Args<K extends keyof Actions> = Actions[K] extends (l: Library, ...a: infer A) => unknown ? A : never;
/** Ejecuta un cambio, avisa el resultado y actualiza la pantalla. Devuelve si se guardó. */
export function useRun() {
  const client = useQueryClient();
  return useCallback(async <K extends keyof Actions>(name: K, args: Args<K>, message?: string): Promise<boolean> => {
    const library = client.getQueryData<Library>(KEY)!;
    try {
      if (DEMO) client.setQueryData<Library>(KEY, (demoActions[name] as (l: Library, ...a: unknown[]) => Library)(library, ...args));
      else {
        await (api[name] as (l: Library, ...a: unknown[]) => Promise<void>)(library, ...args);
        await client.invalidateQueries({ queryKey: KEY });
      }
    } catch (error) { toast(explain(error)); return false; }
    if (message) toast(message);
    return true;
  }, [client]);
}
export const simulate = (workId?: string) => queryClient.setQueryData<Library>(KEY, l => demoActions.simulateRefresh(l ?? demo, workId));
