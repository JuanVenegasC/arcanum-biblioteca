import { Pencil, Plus } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { BookLink, Empty, PageHead, Progress, Section, StatusMark } from '@/components/bits';
import { Cover } from '@/components/Cover';
import { useDialogs } from '@/components/Dialogs';
import { Button } from '@/components/ui';
import * as act from '@/data/actions';
import { useLibrary, useRun } from '@/data/store';
import type { Library, Series as SeriesType, Work } from '@/data/types';
import { percent } from '@/lib/calc';
import { plural } from '@/lib/format';

/** «Tienes 12 de 34. Leídos: 5.» */
function summary(lib: Library, s: SeriesType, owned: Set<string>) {
  const works = act.volumesOf(lib, s), have = works.filter(w => owned.has(w.id)).length, read = works.filter(w => lib.readings.some(r => r.workId === w.id && r.status === 'Leído')).length;
  return { works, have, read, text: s.total ? `Tienes ${have} de ${s.total}` : `Tienes ${plural(have, 'tomo', 'tomos')}` };
}
/** [1, 2, 3, 7] a [[1, 3], [7, 7]]. */
const ranges = (list: number[]) => list.reduce<[number, number][]>((out, n) => { const end = out.at(-1); if (end && end[1] === n - 1) end[1] = n; else out.push([n, n]); return out; }, []);

export default function SeriesList() {
  const lib = useLibrary(), { show } = useDialogs(), owned = act.ownedWorks(lib);
  return (
    <>
      <PageHead title="Series" intro="Mangas, cómics y sagas, tomo por tomo"><Button variant="primary" onClick={() => show({ kind: 'volumes' })}><Plus />Agregar varios tomos</Button></PageHead>
      {!lib.series.length ? <Empty title="Aún no sigues ninguna serie"><p>Agrega varios tomos a la vez, o edita un libro e indica a qué serie pertenece.</p></Empty>
        : <ul className="grid gap-x-10 lg:grid-cols-2">{lib.series.map(s => {
          const { works, have, read, text } = summary(lib, s, owned), first = works.find(w => owned.has(w.id)) ?? works[0];
          return <li key={s.id} className="flex items-center gap-5 border-b py-5">
            <Link to={`/series/${s.id}`} aria-label={`Abrir ${s.title}`} className="w-20 shrink-0"><Cover work={first} edition={act.editionsOf(lib, first.id)[0]} className="lift" /></Link>
            <div className="min-w-0 flex-1"><h2 className="text-2xl"><Link to={`/series/${s.id}`} className="hover:text-gold">{s.title}</Link></h2><p className="text-muted">{s.kind}, {first.author}</p>
              <p className="nums mt-2 mb-2">{text}<span className="text-muted">. {plural(read, 'leído', 'leídos')}</span></p>{s.total && <Progress value={percent(have, s.total)} label={`Tomos de ${s.title} que tienes`} />}</div></li>;
        })}</ul>}
    </>
  );
}

export function SeriesDetail() {
  const { id } = useParams(), lib = useLibrary(), run = useRun(), { show } = useDialogs(), s = lib.series.find(x => x.id === id);
  if (!s) return <><PageHead title="Serie no encontrada" /><Empty title="Esta serie no está en tus registros"><Link className="link" to="/series">Ver tus series</Link></Empty></>;
  const owned = act.ownedWorks(lib), { works, have, read, text } = summary(lib, s, owned), wished = new Set(lib.wishlist.map(w => w.workId)), gaps = ranges(act.unlisted(s, works));
  const action = (w: Work) => {
    const status = act.readingOf(lib, w.id)?.status;
    if (owned.has(w.id)) return <><p className="text-sm"><StatusMark status={status ?? 'Quiero leer'} /></p>{status !== 'Leído' && <Button size="sm" className="mt-2" onClick={() => act.progressOf(lib, w.id)?.pages || act.editionsOf(lib, w.id)[0].pages ? run('setReading', [w.id, { status: 'Leído' }], `Terminaste ${w.title}`) : show({ kind: 'progress', workId: w.id })}>Ya lo leí<span className="sr-only">: {w.title}</span></Button>}</>;
    return <><p className="text-sm text-muted">{wished.has(w.id) ? 'En tu wishlist' : 'No lo tienes'}</p>{wished.has(w.id)
      ? <Button size="sm" className="mt-2" onClick={() => show({ kind: 'copy', workId: w.id })}>Lo compré<span className="sr-only">: {w.title}</span></Button>
      : <Button size="sm" className="mt-2" onClick={() => run('addWish', [w.id], `${w.title} está en tu wishlist`)}>Lo quiero<span className="sr-only">: {w.title}</span></Button>}</>;
  };
  return (
    <>
      <p className="mb-3"><Link className="link" to="/series">Todas las series</Link></p>
      <PageHead title={s.title} intro={`${s.kind}, ${works[0]?.author ?? ''}`}>
        <Button onClick={() => show({ kind: 'series', series: s })}><Pencil />Editar serie</Button>
        <Button variant="primary" onClick={() => show({ kind: 'volumes', series: s, from: gaps[0]?.[0] ?? (works.findLast(w => w.volume !== null)?.volume ?? 0) + 1, to: gaps[0]?.[1] })}><Plus />Agregar tomos</Button>
      </PageHead>
      <div className="mb-10 max-w-xl"><p className="mb-3 text-lg"><span className="serif-num text-3xl">{text}</span><span className="text-muted">. {plural(read, 'leído', 'leídos')}</span></p>
        {s.total ? <Progress value={percent(have, s.total)} label="Tomos que tienes" /> : <p className="text-sm text-muted">Indica en «Editar serie» cuántos tomos tiene para ver tu avance.</p>}</div>
      {gaps.length > 0 && <Section title="Tomos sin registrar" className="mb-12"><ul className="flex flex-wrap gap-2">{gaps.map(([from, to]) => <li key={from}>
        <Button size="sm" onClick={() => show({ kind: 'volumes', series: s, from, to })}><Plus />{from === to ? `Tomo ${from}` : `Del ${from} al ${to}`}</Button></li>)}</ul></Section>}
      <ul className="grid grid-cols-2 gap-y-12 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{works.map(w => (
        <li key={w.id} className="flex flex-col"><div className="shelf flex justify-center px-3 pt-3"><Link to={`/books/${w.id}`} aria-label={`Abrir ${w.title}`} className="block w-full max-w-36"><Cover work={w} edition={act.editionsOf(lib, w.id)[0]} className={owned.has(w.id) ? 'lift' : 'lift opacity-55'} /></Link></div>
          <div className="px-2 pt-6"><h2 className="text-xl"><BookLink id={w.id}>{w.volume === null ? w.title : `Tomo ${w.volume}`}</BookLink></h2>{action(w)}</div></li>))}</ul>
    </>
  );
}
