import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Plus } from 'lucide-react';
import { useState } from 'react';
import * as act from '@/data/actions';
import { details, elsewhereQuery, storePrice, type Elsewhere as Item } from '@/data/prices';
import { LIBRARY_KEY, queryClient, useLibrary, useRun } from '@/data/store';
import type { Edition, Library } from '@/data/types';
import { DEMO } from '@/lib/env';
import { clp, listed, plain } from '@/lib/format';
import { toast } from '@/lib/toast';
import { Cover } from './Cover';
import { Button } from './ui';

/** Tiendas que no permiten búsquedas automáticas: su buscador se abre en otra pestaña. */
const SEARCH: Record<string, string> = {
  buscalibre: 'https://www.buscalibre.cl/libros/search/?q=', antartica: 'https://www.antartica.cl/catalogsearch/result/?q=', atico: 'https://aticolibros.cl/search?q=',
};
/** Tiendas de manga y cómics, solo para esas obras. */
const COMICS: Record<string, string> = {
  panini: 'https://tiendapanini.cl/catalogsearch/result/?q=', neotokyo: 'https://www.neotokyo.cl/search?q=', akibara: 'https://akibara.cl/?s=', shazam: 'https://www.shazamcomics.cl/search?q=', universo6: 'https://universo6.cl/search?q=',
  kodoku: 'https://kodoku.cl/search?q=', bananamanga: 'https://www.bananamangastore.cl/?post_type=product&s=', comixstore: 'https://comixstore.net/search?q=', crazyallcomics: 'https://www.crazyallcomics.cl/catalogsearch/result/?q=',
};
/** «Panini» a secas no es «Panini España»: mezclarlas pondría el precio en la edición de otro país. */
const same = (a: string, b: string) => plain(a).trim() !== '' && plain(a).trim() === plain(b).trim();

/** Otras ediciones a la venta y accesos a las tiendas que hay que revisar a mano. */
export function Elsewhere({ workId }: { workId: string }) {
  const lib = useLibrary(), run = useRun(), work = act.workById(lib, workId), [busy, setBusy] = useState(false);
  const query = useQuery({ ...elsewhereQuery(workId), enabled: !DEMO }), failed = query.data?.failed ?? [];
  const known = new Set(lib.editions.flatMap(e => e.isbn ?? [])), linked = new Set(lib.offers.map(o => o.url));
  const items = (query.data?.items ?? []).filter(x => lib.stores.some(s => s.slug === x.shop.slug) && !linked.has(x.shop.url) && !(x.found.isbn && known.has(x.found.isbn)));
  const seen = new Set(act.offersOf(lib, workId).map(o => o.storeId)), comic = work.kind !== 'Libro', search: Record<string, string> = comic ? { ...SEARCH, ...COMICS } : SEARCH, others = lib.stores.filter(s => search[s.slug] && !seen.has(s.id));
  /** Edición registrada a la que corresponde un resultado sin ISBN: la única de esa editorial. */
  const twinOf = (x: Item, now = lib) => { const twins = x.found.isbn ? [] : act.editionsOf(now, workId).filter(e => same(e.publisher, x.found.publisher)); return twins.length === 1 ? twins[0] : undefined; };
  const add = async (list: Item[]) => {
    setBusy(true);
    let saved = 0;
    const have = new Set(known);
    // Un tomo registrado sin ISBN toma los datos de lo encontrado, en vez de quedar con una edición vacía.
    let blank = act.editionsOf(lib, workId).find(e => !e.isbn);
    for (const x of [...list].sort((a, b) => Number(!a.found.isbn) - Number(!b.found.isbn))) {
      // Se mira la biblioteca al día: la vuelta anterior pudo agregar esa misma edición.
      const twin = twinOf(x, queryClient.getQueryData<Library>(LIBRARY_KEY));
      if (twin) { if (await storePrice(e => e.id === twin.id, x.shop)) saved++; continue; }
      const { shop } = x, f = comic && x.found.publisher ? x.found : await details(x);
      const edition: Edition = { id: '', workId, isbn: f.isbn, publisher: f.publisher, year: f.year, pages: f.pages, format: f.format, coverUrl: f.coverUrl, source: shop.slug };
      const fill = blank && (f.isbn ? !have.has(f.isbn) && (!blank.publisher || same(blank.publisher, f.publisher)) : !blank.publisher && f.publisher) ? blank : undefined;
      if (fill) blank = undefined;
      const next = fill ? { ...edition, id: fill.id, pages: fill.pages || f.pages, year: fill.year ?? f.year, format: fill.format === 'Sin dato' ? f.format : fill.format, coverUrl: fill.coverUrl ?? f.coverUrl } : edition;
      if (!(f.isbn && have.has(f.isbn)) && !await run('saveEdition', [next])) break;
      if (f.isbn) have.add(f.isbn);
      if (await storePrice(e => e.workId === workId && (f.isbn ? e.isbn === f.isbn : e.isbn === null && e.publisher === f.publisher), shop)) saved++;
    }
    if (saved) toast(saved === 1 ? 'Edición y precio agregados' : `${saved} precios agregados con su edición`);
    setBusy(false);
  };
  const names = listed(['Feria Chilena del Libro', 'Contrapunto', 'Ditelibros', comic ? 'Catalonia y las tiendas de manga y cómics' : 'Catalonia']).replace('Ditelibros y Cat', 'Ditelibros, Cat');
  if (DEMO) return null;
  return (
    <section className="mt-10 grid gap-8">
      <div><h2 className="mb-2">{comic ? 'A la venta en otras tiendas' : 'Otras ediciones a la venta'}</h2>
        <p aria-live="polite" className="text-muted">{query.isFetching ? items.length ? 'Sigo buscando en más tiendas…' : `Buscando en ${names}…` : query.isError ? 'No se pudo buscar en otras librerías. '
          : <>{!items.length && `No encontré otras ediciones a la venta. Busqué en ${names}. `}{failed.length > 0 && `No se pudo buscar en: ${lib.stores.filter(x => failed.includes(x.slug)).map(x => x.name).join(', ')}. `}</>}
          {!query.isFetching && (query.isError || failed.length > 0) && <button type="button" className="link" onClick={() => void query.refetch()}>Reintentar</button>}</p>
        {items.length > 0 && <><ul className="divide-y border-y">{items.map(x => <li key={x.shop.url} className="flex items-center gap-4 py-3 max-sm:flex-wrap">
          <Cover work={work} edition={{ coverUrl: x.found.coverUrl } as Edition} className="w-12 shrink-0" />
          <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-5rem)]"><h3 className="text-lg">{x.found.publisher || x.found.title}{x.found.year && `, ${x.found.year}`}</h3>
            <p className="nums text-sm text-muted">{[x.found.format !== 'Sin dato' && x.found.format, x.found.isbn && `ISBN ${x.found.isbn}`, comic && x.found.title, twinOf(x) && 'edición que ya registraste'].filter(Boolean).join(', ')}</p>
            <p className="text-sm">{lib.stores.find(s => s.slug === x.shop.slug)?.name}: <strong className="nums">{clp(x.shop.offers[0].price)}</strong></p></div>
          <Button size="sm" className="max-sm:w-full" disabled={busy} onClick={() => void add(items.filter(y => y === x || (x.found.isbn && y.found.isbn === x.found.isbn)))}><Plus />Agregar<span className="sr-only"> la edición de {x.found.publisher || x.found.title}</span></Button></li>)}</ul>
          {items.length > 1 && <Button className="mt-4" disabled={busy} onClick={() => void add(items)}>{busy ? 'Agregando…' : `Agregar las ${items.length}`}</Button>}</>}</div>
      {others.length > 0 && <div><h2 className="mb-2">Buscar en otras librerías</h2><p className="mb-3 max-w-[65ch] text-muted">Estas no permiten búsquedas automáticas. Ábrelas y registra lo que encuentres en «Agregar precio»: con el enlace en {listed(others.filter(s => s.mode !== 'manual').map(s => s.name)) || 'las que lo permiten'}{others.some(s => s.mode === 'manual') && `; a mano en ${listed(others.filter(s => s.mode === 'manual').map(s => s.name))}`}.</p>
        <div className="flex flex-wrap gap-2">{others.map(s => <Button key={s.id} size="sm" asChild><a href={search[s.slug] + encodeURIComponent(s.slug in COMICS ? work.title : `${work.title} ${work.author.split(',')[0]}`.trim())} target="_blank" rel="noreferrer">{s.name}<ExternalLink /></a></Button>)}</div></div>}
    </section>
  );
}
