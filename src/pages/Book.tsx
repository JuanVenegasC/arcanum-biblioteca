import { motion } from 'framer-motion';
import { Pencil, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Drop, Empty, PageHead, Progress, Segmented } from '@/components/bits';
import { PriceLine } from '@/components/Chart';
import { Cover } from '@/components/Cover';
import { useDialogs } from '@/components/Dialogs';
import { Elsewhere } from '@/components/Elsewhere';
import { Offers } from '@/components/Offers';
import { Button, Field, Tabs, TabsContent, TabsList } from '@/components/ui';
import * as act from '@/data/actions';
import { discardCover } from '@/data/covers';
import { useRefresh } from '@/data/prices';
import { simulate, useLibrary, useRun } from '@/data/store';
import type { Condition, Status } from '@/data/types';
import { bestOffer, bestSeries, priceOf } from '@/lib/calc';
import { DEMO, TODAY } from '@/lib/env';
import { clp, day, plural } from '@/lib/format';
import { toast } from '@/lib/toast';
import { STATUSES } from './Library';

const TABS = [['info', 'Información'], ['ediciones', 'Ediciones'], ['precios', 'Precios'], ['historial', 'Historial'], ['lectura', 'Lectura']] as const;
const PERIODS = [['7', '7 días'], ['30', '30 días'], ['90', '90 días'], ['365', '1 año'], ['all', 'Todo']] as const;

export default function Book() {
  const { id = '' } = useParams(), [params, setParams] = useSearchParams(), lib = useLibrary(), run = useRun(), { show } = useDialogs(), go = useNavigate(), { refresh, busy } = useRefresh();
  const [condition, setCondition] = useState<Condition>('Nuevo'), [period, setPeriod] = useState<string>('365');
  const work = lib.works.find(w => w.id === id);
  if (!work) return <><PageHead title="Libro no encontrado" /><Empty title="Este libro no está en tus registros"><Link className="link" to="/wishlist">Ir a la wishlist</Link></Empty></>;
  const editions = act.editionsOf(lib, id), offers = act.offersOf(lib, id), best = bestOffer(offers, 'Nuevo'), copies = act.copiesOf(lib, id), wished = lib.wishlist.some(w => w.workId === id);
  const main = editions.find(e => e.id === (copies[0]?.editionId ?? best?.editionId)) ?? editions[0], now = act.progressOf(lib, id), status = now?.status ?? 'Quiero leer';
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab')! : 'info';
  const series = bestSeries(offers, condition, TODAY, period === 'all' ? null : Number(period)), prices = series.map(p => p.price);
  const previous = prices.findLast(p => p !== prices.at(-1)) ?? null, mine = lib.readings.filter(r => r.workId === id).map(r => r.id);
  const conditions = <Segmented label="Condición" value={condition} onChange={setCondition} options={[{ value: 'Nuevo', label: 'Nuevos' }, { value: 'Usado', label: 'Usados' }]} />;
  const saga = act.seriesOf(lib, work);
  const facts: [string, string | number | null][] = [['Tipo', work.kind], ['Editorial', main.publisher], ['Año', main.year], ['Páginas', main.pages], ['Formato', main.format], ['Idioma', 'Español'], ['ISBN', main.isbn], ['Género', work.genre]];
  return (
    <article>
      <div className="mb-12 grid gap-8 md:grid-cols-[minmax(200px,280px)_1fr] md:gap-14">
        <div style={{ perspective: 1200 }} className="mx-auto w-56 md:w-full"><motion.div key={id} initial={{ rotateY: -38, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: .75, ease: [.2, .7, .2, 1] }} style={{ transformOrigin: 'left' }}><Cover work={work} edition={main} large /></motion.div></div>
        <div className="self-center">
          <h1 className="text-[clamp(2.5rem,5.5vw,4.2rem)]">{work.title}</h1><p className="mt-2 text-xl text-muted">{work.author}</p>
          {saga && <p className="mt-2">{work.volume === null ? 'De la serie' : `Tomo ${work.volume} de`} <Link className="link" to={`/series/${saga.id}`}>{saga.title}</Link></p>}
          <p className="mt-5">{copies.length ? plural(copies.length, 'ejemplar tuyo', 'ejemplares tuyos') : 'No lo tienes'}{wished && '. En tu wishlist'}</p>
          {best ? <p className="mt-4 flex flex-wrap items-baseline gap-x-3"><span className="serif-num text-4xl">{clp(priceOf(best))}</span><span className="text-muted">nuevo, en {lib.stores.find(s => s.id === best.storeId)!.name}</span></p> : <p className="mt-4 text-muted">Sin ofertas nuevas con stock.</p>}
          <div className="mt-7 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => show({ kind: 'copy', workId: id })}>Registrar compra</Button>
            {!wished && <Button onClick={() => run('addWish', [id], `${work.title} está en tu wishlist`)}>Agregar a wishlist</Button>}
            <Button onClick={() => show({ kind: 'copy', workId: id, acquisition: 'Regalo' })}>Ya lo tengo</Button>
            {wished && <Button onClick={() => show({ kind: 'alert', workId: id })}>Crear alerta</Button>}
          </div>
          <div className="mt-6 max-w-56"><Field label="Estado de lectura"><select className="field" value={status} onChange={e => { const v = e.target.value as Status; void run('setReading', [id, { status: v }], `Estado: ${v}`); }}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field></div>
        </div>
      </div>
      <Tabs value={tab} onValueChange={v => setParams({ tab: v }, { replace: true, preventScrollReset: true })}>
        <TabsList label="Ficha del libro" items={TABS} />
        <TabsContent value="info" className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div><h2 className="mb-3">Sinopsis</h2><p className="max-w-[65ch] text-lg leading-relaxed whitespace-pre-line">{work.synopsis || 'Sin sinopsis registrada.'}</p>
            <h2 className="mt-9 mb-2">Colecciones</h2><div className="flex flex-wrap gap-x-6">{lib.collections.map(c => <label key={c.id} className="flex min-h-11 items-center gap-2.5"><input type="checkbox" className="size-5 accent-[var(--gold)]" checked={c.workIds.includes(id)} onChange={() => run('toggleInCollection', [c.id, id])} />{c.name}</label>)}</div>
            <div className="mt-9 flex flex-wrap gap-2"><Button onClick={() => show({ kind: 'work', workId: id })}><Pencil />Editar libro</Button>
              {act.canRemoveWork(lib, id) && <Button variant="ghost" onClick={() => show({ kind: 'confirm', title: 'Eliminar libro', text: `Se borrarán ${work.title}, sus ediciones, precios y alertas. No se puede deshacer.`, action: 'Eliminar', run: async () => { if (await run('removeWork', [id], `${work.title} fue eliminado`)) { editions.forEach(e => void discardCover(e.coverUrl)); go('/wishlist'); } } })}>Eliminar libro</Button>}</div></div>
          <dl className="h-fit divide-y border-y">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="nums text-right">{v || 'Sin dato'}</dd></div>)}</dl>
        </TabsContent>
        <TabsContent value="ediciones"><Button className="mb-3" onClick={() => show({ kind: 'edition', workId: id })}><Plus />Agregar edición</Button><ul className="grid gap-x-10 lg:grid-cols-2">{editions.map(e => { const o = bestOffer(offers.filter(x => x.editionId === e.id), 'Nuevo'), owned = copies.some(c => c.editionId === e.id);
          return <li key={e.id} className="flex gap-5 border-b py-5"><Cover work={work} edition={e} className="w-24 shrink-0 self-start" /><div><h3>{e.publisher || 'Editorial sin dato'}{e.year && `, ${e.year}`}</h3><p>{[e.format !== 'Sin dato' && e.format, e.pages > 0 && `${e.pages} páginas`].filter(Boolean).join(', ') || 'Formato y páginas sin dato'}</p>{e.isbn && <p className="nums text-sm text-muted">ISBN {e.isbn}</p>}<p className="mt-2">{o ? <>Desde <strong>{clp(priceOf(o))}</strong> nuevo</> : <span className="text-muted">Sin stock nuevo</span>}</p>{owned && <p className="text-sm text-gold">En tu biblioteca</p>}
            <div className="mt-2 -ml-3 flex flex-wrap"><Button size="sm" variant="ghost" onClick={() => show({ kind: 'edition', workId: id, editionId: e.id })}>Editar<span className="sr-only"> la edición de {e.publisher || 'editorial sin dato'}</span></Button>
              {editions.length > 1 && !act.editionInUse(lib, e.id) && <Button size="sm" variant="ghost" onClick={() => show({ kind: 'confirm', title: 'Eliminar edición', text: 'También se borrarán sus precios. No se puede deshacer.', action: 'Eliminar', run: async () => { if (await run('removeEdition', [e.id], 'Edición eliminada')) void discardCover(e.coverUrl); } })}>Eliminar</Button>}</div></div></li>; })}</ul></TabsContent>
        <TabsContent value="precios"><div className="mb-5 flex flex-wrap items-center justify-between gap-3">{conditions}<div className="flex flex-wrap gap-2"><Button onClick={() => show({ kind: 'offer', workId: id })}><Plus />Agregar precio</Button>
          {wished && (DEMO ? <Button onClick={() => { simulate(id); toast('Actualización simulada'); }}><RefreshCw />Simular actualización</Button> : <Button disabled={busy} onClick={() => void refresh(id)}><RefreshCw className={busy ? 'animate-spin' : ''} />{busy ? 'Consultando…' : 'Actualizar'}</Button>)}</div></div><Offers offers={offers} condition={condition} />{wished && <Elsewhere workId={id} />}
          {DEMO && <p className="mt-4 text-sm text-muted">En esta demostración, los enlaces abren la portada de cada tienda y no el producto.</p>}</TabsContent>
        <TabsContent value="historial"><div className="mb-6 flex flex-wrap gap-3">{conditions}<Segmented label="Período" value={period} onChange={setPeriod} options={PERIODS.map(([value, label]) => ({ value, label }))} /></div>
          {prices.length ? <><dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-5">{([['Actual', prices.at(-1)!], ['Anterior', previous], ['Mínimo', Math.min(...prices)], ['Máximo', Math.max(...prices)], ['Promedio', Math.round(prices.reduce((a, b) => a + b) / prices.length)]] as const).map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="serif-num text-2xl">{v === null ? 'Sin cambios' : clp(v)}</dd>{k === 'Actual' && <Drop before={previous} after={v!} />}</div>)}</dl><PriceLine points={series} format={clp} /></> : <p className="text-muted">No hay historial disponible para esta condición.</p>}</TabsContent>
        <TabsContent value="lectura" className="grid gap-10 lg:grid-cols-2">
          <div><p className="mb-3">{now ? <>Página <strong className="serif-num text-3xl">{now.page}</strong> de {now.pages}. Quedan {plural(now.pages - now.page, 'página', 'páginas')}.</> : 'Aún no empiezas este libro.'}</p><Progress value={now?.percent ?? 0} label="Avance de lectura" />
            <p className="mt-3 text-muted">{now?.start && `Inicio: ${day(now.start)}. `}{now?.end && `Fin: ${day(now.end)}.`}</p>{status !== 'Leído' && <Button variant="primary" className="mt-5" onClick={() => show({ kind: 'progress', workId: id })}>{now ? 'Actualizar progreso' : 'Empezar a leer'}</Button>}</div>
          <div><h2 className="mb-2">Avances</h2><ul className="divide-y">{lib.advances.filter(a => mine.includes(a.readingId)).toSorted((a, b) => b.date.localeCompare(a.date)).map(a => <li key={a.id} className="flex justify-between py-2.5"><span className="nums text-muted">{day(a.date)}</span><span>De la {a.from} a la {a.to}</span></li>)}</ul>{!mine.length && <p className="text-muted">Tus avances aparecerán aquí.</p>}</div>
        </TabsContent>
      </Tabs>
    </article>
  );
}
