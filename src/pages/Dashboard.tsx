import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { LibraryScene } from '@/art/LibraryScene';
import { BookLink, Drop, Empty, Progress, Section, StatusMark } from '@/components/bits';
import { Cover } from '@/components/Cover';
import { useDialogs } from '@/components/Dialogs';
import { Button, Modal, Switch } from '@/components/ui';
import * as act from '@/data/actions';
import { TODAY } from '@/lib/env';
import { useLibrary, useRun } from '@/data/store';
import { bestChange, bestOffer, pagesIn, percent, spentIn } from '@/lib/calc';
import { clp, day, MONTHS_LONG, num, plural } from '@/lib/format';

const PARTS = [['leyendo', 'Continuar leyendo'], ['metas', 'Metas del año'], ['presupuesto', 'Presupuesto del mes'], ['bajadas', 'Bajadas de precio'], ['recientes', 'Últimos libros añadidos']] as const;

/** Meta anual dibujada como el limbo graduado de un astrolabio. */
function Dial({ value, goal, unit }: { value: number; goal: number; unit: string }) {
  const p = Math.min(1, value / goal), C = 2 * Math.PI * 62;
  return (
    <div className="grid min-w-0 justify-items-center gap-2 text-center">
      <div className="relative aspect-square w-full max-w-40">
        <svg viewBox="0 0 160 160" className="size-full" aria-hidden="true">
          {Array.from({ length: 60 }, (_, i) => <path key={i} d={`M80 ${i % 5 ? 5 : 1}V9`} transform={`rotate(${i * 6} 80 80)`} stroke="var(--gold)" strokeWidth={i % 5 ? .8 : 1.6} opacity=".7" />)}
          <circle cx="80" cy="80" r="62" fill="none" stroke="var(--raised)" strokeWidth="9" />
          <circle cx="80" cy="80" r="62" fill="none" stroke="var(--chart)" strokeWidth="9" strokeDasharray={`${C * p} ${C}`} transform="rotate(-90 80 80)" />
          <circle cx="80" cy="80" r="51" fill="none" stroke="var(--gold)" strokeWidth=".8" opacity=".6" />
        </svg>
        <span className="absolute inset-0 grid place-content-center"><span className="serif-num text-4xl">{num(value)}</span></span>
      </div>
      <p>{unit}<span className="block text-sm text-muted">{percent(value, goal)} % de {num(goal)}</span></p>
    </div>
  );
}

export default function Dashboard() {
  const lib = useLibrary(), run = useRun(), { show } = useDialogs(), [custom, setCustom] = useState(false);
  const { settings: s } = lib, year = TODAY.slice(0, 4), month = TODAY.slice(0, 7), on = (k: string) => !s.hidden.includes(k);
  const active = lib.readings.filter(r => r.status === 'Leyendo'), done = act.finished(lib, year).length, comics = act.finished(lib, year, true).length;
  const spent = spentIn(lib.copies, month), left = s.budget - spent;
  const drops = lib.wishlist.map(w => ({ w, o: bestOffer(act.offersOf(lib, w.workId), 'Nuevo'), c: bestChange(act.offersOf(lib, w.workId), 'Nuevo', TODAY) }))
    .filter(({ o, c }) => o && c && c.before > c.after).sort((a, b) => b.c!.date.localeCompare(a.c!.date)).slice(0, 4);
  // De una serie se muestra solo el último tomo.
  const shelves = new Map(lib.works.map(w => [w.id, w.series ? `${w.kind} ${w.series}` : w.id])), shelfOf = (id: string) => shelves.get(id);
  const recent = [...lib.wishlist.map(w => ({ id: w.workId, date: w.addedAt, edition: undefined as string | undefined })),
    ...lib.copies.map(c => ({ id: act.editionById(lib, c.editionId).workId, date: c.date, edition: c.editionId }))]
    .sort((a, b) => b.date.localeCompare(a.date)).filter((x, i, all) => all.findIndex(y => shelfOf(y.id) === shelfOf(x.id)) === i).slice(0, 6);
  return (
    <div className="grid grid-cols-1 gap-12">
      <header className="bound relative isolate overflow-hidden rounded-[3px] border">
        <LibraryScene className="absolute inset-0 -z-10 size-full" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,var(--veil)_22%,color-mix(in_srgb,var(--veil)_82%,transparent)_44%,transparent_72%)] max-sm:bg-[linear-gradient(0deg,var(--veil)_38%,transparent_88%)]" />
        <div className="flex min-h-76 flex-col justify-end p-7 max-sm:pt-36 sm:max-w-[25rem] lg:max-w-[34rem] sm:justify-center sm:p-11">
          <h1>{s.name ? `Tu biblioteca te espera, ${s.name}` : 'Tu biblioteca te espera'}</h1>
          <p className="mt-3 text-lg">{plural(done, 'libro leído', 'libros leídos')}{comics > 0 && ` y ${plural(comics, 'manga o cómic leído', 'mangas y cómics leídos')}`} este año, {plural(lib.wishlist.length, 'pendiente', 'pendientes')} en tu wishlist y {plural(lib.copies.length, 'ejemplar', 'ejemplares')} en tus estantes.</p>
        </div>
      </header>

      {on('leyendo') && <Section title="Continuar leyendo" action={<Link className="link" to="/reading">Ver mis lecturas</Link>}>
        {active.length ? <div className="grid gap-6">{active.map(r => {
          const w = act.workById(lib, r.workId), e = act.editionById(lib, r.editionId), p = percent(r.page, e.pages);
          return (
            <article key={r.id} className="panel bound grain grid items-center gap-6 p-7 sm:grid-cols-[170px_1fr] sm:gap-10 sm:p-9">
              <Link to={`/books/${w.id}`} aria-label={`Abrir ${w.title}`} className="mx-auto w-40 sm:w-full"><Cover work={w} edition={e} large className="lift" /></Link>
              <div className="relative z-10">
                <h3 className="text-4xl"><BookLink id={w.id}>{w.title}</BookLink></h3><p className="mt-1 text-muted">{w.author}</p>
                <div className="mt-6 mb-3 flex flex-wrap items-baseline justify-between gap-2"><span>Página <strong className="serif-num text-3xl">{r.page}</strong> de {e.pages}</span><span className="text-muted">Quedan {plural(e.pages - r.page, 'página', 'páginas')}</span></div>
                <Progress value={p} label={`Avance de ${w.title}`} />
                <div className="mt-6 flex flex-wrap items-center gap-5"><Button variant="primary" onClick={() => show({ kind: 'progress', workId: w.id })}>Actualizar progreso</Button><span className="serif-num text-2xl">{p} %</span></div>
              </div>
            </article>
          );
        })}</div> : <div className="panel"><Empty title="Ningún libro abierto"><p>Elige uno de tu biblioteca y registra su primera página.</p></Empty></div>}
      </Section>}

      {(on('metas') || on('presupuesto')) && <div className="grid gap-12 lg:grid-cols-2">
        {on('metas') && <Section title={`Metas de ${year}`}><div className="grid grid-cols-2 gap-4 pt-2">
          <Dial value={done} goal={s.goalBooks} unit={done === 1 ? 'libro leído' : 'libros leídos'} /><Dial value={pagesIn(lib.advances, year)} goal={s.goalPages} unit="páginas leídas" /></div>
          {comics > 0 && <p className="mt-4 text-center text-muted">Además, {plural(comics, 'manga o cómic leído', 'mangas y cómics leídos')}. Suman páginas, pero no libros.</p>}</Section>}
        {on('presupuesto') && <Section title={`Presupuesto de ${MONTHS_LONG[Number(month.slice(5)) - 1]}`} action={<Link className="link" to="/finances">Ver finanzas</Link>}>
          <p className={left < 0 ? 'text-wine' : ''}><span className="serif-num text-5xl">{clp(Math.abs(left))}</span> <span className="text-lg">{left < 0 ? 'sobre el presupuesto' : 'disponibles'}</span></p>
          <div className="my-5"><Progress value={s.budget ? Math.round(spent / s.budget * 100) : 0} label="Presupuesto utilizado" /></div>
          <dl className="nums divide-y border-y"><div className="flex justify-between py-2.5"><dt className="text-muted">Gastado, con despacho</dt><dd>{clp(spent)}</dd></div><div className="flex justify-between py-2.5"><dt className="text-muted">Presupuesto mensual</dt><dd>{clp(s.budget)}</dd></div></dl>
        </Section>}
      </div>}

      {on('bajadas') && <Section title="Bajadas de precio" action={<Link className="link" to="/prices">Comparar precios</Link>}>
        {drops.length ? <ul className="divide-y border-y">{drops.map(({ w, o, c }) => {
          const k = act.workById(lib, w.workId);
          return <li key={k.id} className="flex items-center gap-4 py-3.5"><Cover work={k} edition={act.editionById(lib, o!.editionId)} className="w-12 shrink-0" />
            <div className="min-w-0 flex-1"><h3><BookLink id={k.id} tab="precios">{k.title}</BookLink></h3><p className="text-sm text-muted">{lib.stores.find(x => x.id === o!.storeId)!.name}, nuevo, el {day(c!.date)}</p></div>
            <p className="text-right"><s className="nums text-sm text-muted max-sm:block sm:mr-2">{clp(c!.before)}</s><span className="serif-num text-2xl">{clp(c!.after)}</span><span className="block text-sm"><Drop before={c!.before} after={c!.after} /></span></p></li>;
        })}</ul> : <p className="text-muted">Ningún libro de tu wishlist ha bajado de precio.</p>}
      </Section>}

      {on('recientes') && <Section title="Últimos libros añadidos">
        {recent.length ? <ul className="grid grid-cols-3 gap-y-8 lg:grid-cols-6">{recent.map(x => {
          const w = act.workById(lib, x.id), st = act.readingOf(lib, x.id)?.status;
          return <li key={x.id} className="flex flex-col"><div className="shelf flex flex-1 items-end justify-center px-2 sm:px-4"><Link to={`/books/${w.id}`} aria-label={w.title} className="block w-full max-w-36"><Cover work={w} edition={x.edition ? act.editionById(lib, x.edition) : act.editionsOf(lib, x.id)[0]} className="lift" /></Link></div>
            <p className="mt-6 px-2 text-center text-sm">{x.edition ? <StatusMark status={st ?? 'Quiero leer'} /> : 'En wishlist'}<span className="block text-muted">{day(x.date)}</span></p></li>;
        })}</ul> : <p className="text-muted">Aún no hay libros. Usa «Agregar libro» para registrar el primero.</p>}
      </Section>}

      <Button className="justify-self-center" onClick={() => setCustom(true)}><SlidersHorizontal />Personalizar inicio</Button>
      <Modal open={custom} onOpenChange={setCustom} title="Personalizar inicio" description="Elige qué secciones quieres ver.">
        <ul className="divide-y">{PARTS.map(([k, label]) => <li key={k} className="flex min-h-13 items-center justify-between"><label htmlFor={'p-' + k}>{label}</label>
          <Switch id={'p-' + k} checked={on(k)} onCheckedChange={v => run('saveSettings', [{ hidden: v ? s.hidden.filter(x => x !== k) : [...s.hidden, k] }])} /></li>)}</ul>
      </Modal>
    </div>
  );
}
