import { Grid2X2, List, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { BookLink, Drop, Empty, PageHead, Price, Segmented } from '@/components/bits';
import { Cover } from '@/components/Cover';
import { KINDS } from '@/components/BookForms';
import { useDialogs } from '@/components/Dialogs';
import { Button, Field } from '@/components/ui';
import * as act from '@/data/actions';
import { TODAY } from '@/lib/env';
import { useLibrary, useRun } from '@/data/store';
import type { Condition, Work } from '@/data/types';
import { bestChange, bestOffer, priceOf } from '@/lib/calc';
import { day, plain, plural } from '@/lib/format';

const START = { text: '', kind: '', publisher: '', genre: '', min: '', max: '', format: '', condition: 'Nuevo' as Condition, stock: false, sort: 'date' };
/** «Berserk 2» va antes que «Berserk 10». */
const byTitle = (a: Work, b: Work) => a.title.localeCompare(b.title, 'es', { numeric: true });
const unique = (v: string[]) => [...new Set(v.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

export default function Wishlist() {
  const lib = useLibrary(), run = useRun(), { show } = useDialogs();
  const [view, setView] = useState<'grid' | 'list'>('grid'), [f, setF] = useState(START), [more, setMore] = useState(false);
  const set = (x: Partial<typeof START>) => setF({ ...f, ...x });
  const all = lib.wishlist.map(w => {
    const work = act.workById(lib, w.workId), editions = act.editionsOf(lib, w.workId).filter(e => (!f.format || e.format === f.format) && (!f.publisher || e.publisher === f.publisher));
    const ids = editions.map(e => e.id), offers = act.offersOf(lib, w.workId).filter(o => ids.includes(o.editionId)), best = bestOffer(offers, f.condition);
    const stores = new Set(offers.filter(o => o.inStock !== false && o.condition === f.condition).map(o => o.storeId)).size;
    return { w, work, editions, best, stores, change: bestChange(offers, f.condition, TODAY) };
  });
  const rows = all.filter(({ work, editions, best }) => editions.length && plain(`${work.title} ${work.author}`).includes(plain(f.text).trim()) && (!f.kind || work.kind === f.kind) && (!f.genre || work.genre === f.genre)
    && (!f.min || (best && priceOf(best) >= Number(f.min))) && (!f.max || (best && priceOf(best) <= Number(f.max))) && (!f.stock || best))
    .sort((a, b) => f.sort === 'price' ? (a.best ? priceOf(a.best) : Infinity) - (b.best ? priceOf(b.best) : Infinity)
      : f.sort === 'date' ? b.w.addedAt.localeCompare(a.w.addedAt) || byTitle(a.work, b.work) : f.sort === 'title' ? byTitle(a.work, b.work) : a.work.author.localeCompare(b.work.author, 'es') || byTitle(a.work, b.work));
  const editions = lib.wishlist.flatMap(w => act.editionsOf(lib, w.workId));
  const remove = (id: string, title: string) => show({ kind: 'confirm', title: 'Quitar de la wishlist', text: `${title} saldrá de tu wishlist y se borrarán sus alertas.`, action: 'Quitar libro', run: () => void run('removeWish', [id], `${title} salió de tu wishlist`) });
  return (
    <>
      <PageHead title="Wishlist" intro={`${plural(lib.wishlist.length, 'libro', 'libros')} que quieres conseguir`}>
        <Segmented label="Vista" value={view} onChange={setView} options={[{ value: 'grid', label: 'Portadas', icon: <Grid2X2 /> }, { value: 'list', label: 'Lista', icon: <List /> }]} />
      </PageHead>
      <form className="mb-10 grid grid-cols-2 items-end gap-3 border-y py-4 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]" onSubmit={e => e.preventDefault()}>
        <div className="max-lg:col-span-2"><Field label="Título o autor"><input className="field" value={f.text} onChange={e => set({ text: e.target.value })} /></Field></div>
        <Field label="Condición"><select className="field" value={f.condition} onChange={e => set({ condition: e.target.value as Condition })}><option value="Nuevo">Nuevos</option><option value="Usado">Usados</option></select></Field>
        <Field label="Ordenar por"><select className="field" value={f.sort} onChange={e => set({ sort: e.target.value })}><option value="date">Más recientes</option><option value="price">Menor precio</option><option value="title">Título</option><option value="author">Autor</option></select></Field>
        <Field label="Tipo"><select className="field" value={f.kind} onChange={e => set({ kind: e.target.value })}><option value="">Todos</option>{KINDS.map(k => <option key={k}>{k}</option>)}</select></Field>
        <Button aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal />{more ? 'Menos filtros' : 'Más filtros'}</Button>
        {more && <div className="col-span-full grid grid-cols-2 items-end gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Field label="Editorial"><select className="field" value={f.publisher} onChange={e => set({ publisher: e.target.value })}><option value="">Todas</option>{unique(editions.map(e => e.publisher)).map(v => <option key={v}>{v}</option>)}</select></Field>
          <Field label="Género"><select className="field" value={f.genre} onChange={e => set({ genre: e.target.value })}><option value="">Todos</option>{unique(all.map(a => a.work.genre)).map(v => <option key={v}>{v}</option>)}</select></Field>
          <Field label="Formato"><select className="field" value={f.format} onChange={e => set({ format: e.target.value })}><option value="">Todos</option><option>Tapa dura</option><option>Tapa blanda</option><option>Bolsillo</option></select></Field>
          <Field label="Precio mínimo"><input className="field" type="number" min={0} value={f.min} onChange={e => set({ min: e.target.value })} /></Field>
          <Field label="Precio máximo"><input className="field" type="number" min={0} value={f.max} onChange={e => set({ max: e.target.value })} /></Field>
          <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--gold)]" checked={f.stock} onChange={e => set({ stock: e.target.checked })} />Solo con stock</label>
        </div>}
      </form>
      {!lib.wishlist.length ? <Empty title="Tu wishlist está vacía"><Button variant="primary" className="mt-3" onClick={() => show({ kind: 'add' })}>Agregar un libro</Button></Empty>
        : !rows.length ? <Empty title="Ningún libro coincide"><Button className="mt-3" onClick={() => setF(START)}>Limpiar filtros</Button></Empty>
        : view === 'grid' ? (
          <ul className="grid grid-cols-2 gap-y-12 md:grid-cols-3 xl:grid-cols-4">{rows.map(({ w, work, editions: es, best, stores, change }) => (
            <li key={work.id} className="flex flex-col">
              <div className="shelf flex justify-center px-3 pt-3 sm:px-7"><Link to={`/books/${work.id}`} aria-label={`Abrir ${work.title}`} className="block w-full max-w-52"><Cover work={work} edition={es.find(e => e.id === best?.editionId) ?? es[0]} className="lift" /></Link></div>
              <div className="flex flex-1 flex-col px-2 pt-6 sm:px-5">
                <h2 className="text-2xl"><BookLink id={work.id}>{work.title}</BookLink></h2><p className="text-muted">{work.author}</p>
                <div className="mt-3 mb-4">{best ? <><Price value={priceOf(best)} className="text-3xl" /><p className="text-sm text-muted">{f.condition.toLowerCase()}, en {plural(stores, 'tienda', 'tiendas')}</p><p className="text-sm">{change && <Drop {...change} />}</p></> : <p className="text-muted">Sin stock {f.condition === 'Nuevo' ? 'nuevo' : 'usado'}</p>}</div>
                <div className="mt-auto flex flex-wrap gap-2"><Button size="sm" asChild><Link to={`/books/${work.id}?tab=precios`}>Comparar</Link></Button><Button size="sm" onClick={() => show({ kind: 'copy', workId: work.id })}>Lo compré</Button>
                  <Button size="sm" variant="ghost" className="px-2" aria-label={`Quitar ${work.title}`} onClick={() => remove(w.workId, work.title)}><X /></Button></div>
              </div>
            </li>))}</ul>
        ) : (
          <ul className="divide-y border-b">{rows.map(({ w, work, editions: es, best, stores, change }) => (
            <li key={work.id} className="grid grid-cols-[4rem_1fr] items-center gap-x-5 gap-y-3 py-4 md:grid-cols-[4rem_1fr_11rem_auto]">
              <Link to={`/books/${work.id}`} aria-label={`Abrir ${work.title}`}><Cover work={work} edition={es.find(e => e.id === best?.editionId) ?? es[0]} /></Link>
              <div><h2 className="text-2xl"><BookLink id={work.id}>{work.title}</BookLink></h2><p className="text-muted">{work.author}</p><p className="text-sm text-muted">Añadido el {day(w.addedAt)}</p></div>
              <div className="max-md:col-start-2">{best ? <><Price value={priceOf(best)} /><p className="text-sm text-muted">{f.condition.toLowerCase()}, en {plural(stores, 'tienda', 'tiendas')}</p><p className="text-sm">{change && <Drop {...change} />}</p></> : <span className="text-muted">Sin stock {f.condition === 'Nuevo' ? 'nuevo' : 'usado'}</span>}</div>
              <div className="flex flex-wrap gap-2 max-md:col-start-2"><Button size="sm" asChild><Link to={`/books/${work.id}?tab=precios`}>Comparar</Link></Button><Button size="sm" onClick={() => show({ kind: 'copy', workId: work.id })}>Lo compré</Button><Button size="sm" variant="ghost" className="px-2" aria-label={`Quitar ${work.title}`} onClick={() => remove(w.workId, work.title)}><X /></Button></div>
            </li>))}</ul>
        )}
    </>
  );
}
