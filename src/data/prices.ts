/** Consulta de precios en las librerías, a través de la función `precios` de Supabase. */
import { queryOptions, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { drawn, parseShop, relatedBook, sameBook, searchTerms, splitTitle, strayIsbn, type Found } from '@/lib/catalog';
import { plural } from '@/lib/format';
import { SUPABASE_URL } from '@/lib/env';
import { db } from '@/lib/supabase';
import { toast } from '@/lib/toast';
import { editionById, editionsOf, workById } from './actions';
import { api } from './api';
import { LIBRARY_KEY, queryClient } from './store';
import type { Edition, Library, Offer } from './types';

async function ask<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().functions.invoke('precios', { body });
  if (!error) return data as T;
  const response = (error as { context?: unknown }).context;
  const detail = response instanceof Response ? await response.json().catch(() => null) as { error?: string } | null : null;
  throw new Error(detail?.error ?? 'No hubo respuesta. Revisa que la función «precios» esté publicada en Supabase.');
}
const say = (error: unknown) => error instanceof Error ? error.message : 'No se pudieron consultar los precios.';

type Shop = NonNullable<Found['shop']>;
/** Guarda precios leídos en una tienda. Va directo a la tabla: agregar una tienda no es una bajada y no debe crear avisos. */
async function keepOffers(lib: Library, editionId: string, shop: Shop): Promise<boolean> {
  const store = lib.stores.find(s => s.slug === shop.slug);
  if (!store || !shop.offers.length) return false;
  const { error } = await db().from('offers').upsert(shop.offers.map(o => ({
    edition_id: editionId, store_id: store.id, condition: o.condition, url: shop.url, price_clp: o.price, list_price_clp: o.list, in_stock: o.stock, checked_at: new Date().toISOString(),
  })), { onConflict: 'edition_id,store_id,condition,url' });
  if (error) console.error(error);
  return !error;
}
const reload = () => queryClient.invalidateQueries({ queryKey: LIBRARY_KEY });

const readPage = (url: string) => ask<Record<string, unknown>>({ action: 'book', url }).then(parseShop);
/** La edición de ese ISBN dentro del libro; si no existe, la crea con los datos leídos. */
async function editionFor(workId: string, isbn: string, found: Found | null): Promise<string> {
  const find = () => queryClient.getQueryData<Library>(LIBRARY_KEY)!.editions.find(e => e.isbn === isbn), old = find();
  if (old && old.workId !== workId) throw new Error(`El ISBN ${isbn} ya está registrado en otro de tus libros.`);
  if (old) return old.id;
  await api.saveEdition(queryClient.getQueryData<Library>(LIBRARY_KEY)!, {
    id: '', workId, isbn, publisher: found?.publisher ?? '', year: found?.year ?? null, pages: found?.pages ?? 0, format: found?.format ?? 'Sin dato', coverUrl: found?.coverUrl ?? null, source: found?.shop?.slug,
  });
  await reload();
  return find()!.id;
}
/** Lee el precio de la ficha pegada y la deja vinculada. Si es de otra edición del mismo libro, la agrega. */
export async function linkPrice(lib: Library, editionId: string, url: string): Promise<{ error: string } | { done: string }> {
  const { isbn, workId } = editionById(lib, editionId), unsaved = { error: 'Leí el precio, pero no se pudo guardar. Intenta otra vez.' };
  try {
    if (!strayIsbn(url, isbn)) {
      const shop = await ask<Shop & { title?: string }>({ action: 'link', isbn, url }), work = workById(lib, workId);
      // Muchas tiendas de manga no publican el ISBN: al menos el número de tomo debe calzar.
      const theirs = shop.title ? splitTitle(shop.title).volume : null, mine = searchTerms(work).volume;
      if (theirs !== null && mine !== null && drawn(work) && theirs !== mine) return { error: `Ese enlace es de otro tomo: «${shop.title}».` };
      return await keepOffers(lib, editionId, shop) ? { done: 'Precio agregado y enlace guardado' } : unsaved;
    }
    const found = await readPage(url), other = found.isbn ?? strayIsbn(url, isbn)!;
    if (!relatedBook(workById(lib, workId), found)) return { error: `Ese enlace es de otro libro: «${found.title}».` };
    if (!found.shop?.offers.length) return { error: 'La tienda no tiene ese libro a la venta ahora.' };
    return await keepOffers(lib, await editionFor(workId, other, found), found.shop) ? { done: `Era otra edición, con ISBN ${other}. La agregué con su precio.` } : unsaved;
  } catch (error) { return { error: say(error) }; }
}
/** Pasa un precio mal ubicado, con su historial, a la edición que indica su enlace. */
export async function moveOffer(lib: Library, offer: Offer): Promise<void> {
  const { isbn, workId } = editionById(lib, offer.editionId), other = strayIsbn(offer.url, isbn)!;
  try {
    const edition = await editionFor(workId, other, await readPage(offer.url!).catch(() => null));
    const { error } = await db().from('offers').update({ edition_id: edition }).eq('edition_id', offer.editionId).eq('url', offer.url!);
    if (error) throw new Error(error.code === '23505' ? 'Esa edición ya tiene este precio. Quita el repetido.' : 'No se pudo mover el precio. Intenta otra vez.');
    await reload();
    toast(`Precio movido a la edición con ISBN ${other}`);
  } catch (error) { toast(say(error)); }
}
/** Guarda el precio en la edición, ya registrada, que cumpla la condición. */
export async function storePrice(match: (e: Edition) => boolean, shop: Shop): Promise<boolean> {
  const lib = queryClient.getQueryData<Library>(LIBRARY_KEY)!, edition = lib.editions.findLast(match);
  if (!edition || !await keepOffers(lib, edition.id, shop)) { toast('El libro quedó guardado, pero no su precio.'); return false; }
  await reload();
  return true;
}

/** Lo que falte de una edición encontrada en una página de resultados se lee de su ficha, si la tienda responde. */
export async function details({ found, shop }: Elsewhere): Promise<Found> {
  if (found.isbn) return found;
  const full = await readPage(shop.url).catch(() => null);
  return full ? { ...full, coverUrl: full.coverUrl ?? found.coverUrl } : found;
}
export interface Elsewhere { found: Found; shop: Shop }
interface Answer { items: Record<string, unknown>[]; failed: string[] }
interface Results { items: Elsewhere[]; failed: string[] }
/** Tiendas que se buscan, agrupadas por lo que demoran: las del último grupo exigen una pausa larga entre consultas. */
export const GROUPS = {
  books: [['feria', 'catalonia'], ['contrapunto', 'ditelibros']],
  comics: [['damemimanga', 'nubecomics', 'bazarhistorias', 'bazinga', 'porcinomangas', 'ashcomics'], ['feria', 'catalonia'], ['contrapunto', 'ditelibros', 'ramenmanga', 'mangafans', 'comarca', 'goblin', 'encuadro', 'todocomics', 'piedrabruja']],
};
/** Busca el libro en las tiendas con catálogo público y entrega cada grupo apenas responde. La misma edición se guarda sola; las otras se ofrecen. */
export const elsewhereQuery = (workId: string) => queryOptions({
  queryKey: ['elsewhere', workId], staleTime: 12 * 3_600_000, gcTime: Infinity, retry: false,
  queryFn: async (): Promise<Results> => {
    const current = () => queryClient.getQueryData<Library>(LIBRARY_KEY)!, start = current(), work = workById(start, workId);
    const terms = { ...searchTerms(work), comics: drawn(work), isbns: editionsOf(start, workId).flatMap(e => e.isbn ?? []) }, groups = GROUPS[terms.comics ? 'comics' : 'books'];
    let whole: Promise<Answer> | undefined, problem: unknown, wrong = 0;
    // Si la función publicada es anterior a la búsqueda por grupos, se hace una sola búsqueda completa.
    const search = (stores: string[]) => ask<Answer>({ action: 'search', stores, ...terms }).catch(error => {
      if (!/Falta indicar/.test(say(error))) throw error;
      return whole ??= ask<Answer>({ action: 'find', ...terms });
    });
    const items = new Map<string, Elsewhere>(), names = new Set<string>(), failed = new Set<string>();
    const results = (): Results => {
      const list = [...items.values()].map(x => {
        // La misma edición en dos tiendas: la que trae menos datos se completa con la otra.
        const twin = x.found.isbn && !x.found.publisher && [...items.values()].find(y => y.found.isbn === x.found.isbn && y.found.publisher);
        return twin ? { ...x, found: { ...twin.found, shop: x.shop } } : x;
      });
      return { items: list.sort((a, b) => a.shop.offers[0].price - b.shop.offers[0].price).slice(0, 40), failed: [...failed] };
    };
    await Promise.all(groups.map(async stores => {
      let r: Answer;
      try { r = await search(stores); } catch (error) { problem = error; wrong++; stores.forEach(s => failed.add(s)); return; }
      r.failed.forEach(s => failed.add(s));
      for (const found of r.items.map(parseShop)) {
        const { shop } = found, lib = current();
        if (!shop) continue;
        // La biblioteca se mira al día: se puede agregar una edición mientras las otras tiendas responden.
        const mine = found.isbn && editionsOf(lib, workId).find(e => e.isbn === found.isbn);
        if (!mine) { if (sameBook(work, found)) items.set(shop.url, { found, shop }); }
        else if (!lib.offers.some(o => o.editionId === mine.id && o.url === shop.url) && await keepOffers(lib, mine.id, shop)) names.add(lib.stores.find(s => s.slug === shop.slug)!.name);
      }
      if (items.size) queryClient.setQueryData(['elsewhere', workId], results());
    }));
    if (wrong === groups.length) throw problem;
    if (names.size) { await reload(); toast(`También está en ${[...names].join(' y ')}. Precio guardado.`); }
    return results();
  },
});

interface Round { saved: number; checked: number; pending: number; failed: string[] }
/** Botón «Actualizar precios»: consulta por tandas hasta terminar. */
export function useRefresh() {
  const client = useQueryClient(), [busy, setBusy] = useState(false);
  const refresh = useCallback(async (workId?: string) => {
    setBusy(true);
    let checked = 0;
    const failed = new Set<string>();
    try {
      for (let round = 0; round < 6; round++) {
        const r = await ask<Round>({ action: 'refresh', book: workId });
        checked += r.checked; r.failed.forEach(f => failed.add(f));
        await client.invalidateQueries({ queryKey: LIBRARY_KEY });
        if (!r.pending || !r.checked) break;
      }
      const names = client.getQueryData<Library>(LIBRARY_KEY)!.stores.filter(s => failed.has(s.slug)).map(s => s.name);
      toast(names.length ? `Con problemas en ${names.join(' y ')}. Se conservan sus últimos precios.` : checked ? `Listo: ${plural(checked, 'consulta', 'consultas')} a las librerías` : 'Nada nuevo que consultar. Cada libro se revisa como máximo cada 30 minutos.');
    } catch (error) { toast(say(error)); }
    setBusy(false);
  }, [client]);
  return { refresh, busy };
}

export async function dailyActive(): Promise<boolean> {
  const { data, error } = await db().rpc('daily_prices_active');
  if (error) throw error;
  return data as boolean;
}
export async function setDaily(active: boolean): Promise<void> {
  const { error } = await db().rpc('set_daily_prices', { p_active: active, p_url: new URL(SUPABASE_URL!).origin });
  if (error) throw error;
}
