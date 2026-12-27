import { useState } from 'react';
import { Link } from 'react-router';
import { BookLink, Empty, PageHead, Progress, Section } from '@/components/bits';
import { Cover } from '@/components/Cover';
import { useDialogs } from '@/components/Dialogs';
import { Button, Tabs, TabsContent, TabsList } from '@/components/ui';
import * as act from '@/data/actions';
import { useLibrary } from '@/data/store';
import { percent } from '@/lib/calc';
import { day, plural } from '@/lib/format';
import { STATUSES } from './Library';

export default function Reading() {
  const lib = useLibrary(), { show } = useDialogs(), [tab, setTab] = useState('Leyendo');
  const wanted = lib.works.filter(w => !act.readingOf(lib, w.id) && (act.copiesOf(lib, w.id).length || lib.wishlist.some(x => x.workId === w.id)));
  const advances = lib.advances.toSorted((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const lists = Object.fromEntries(STATUSES.map(s => [s, lib.readings.filter(r => r.status === s)]));
  const total = (s: string) => lists[s].length + (s === 'Quiero leer' ? wanted.length : 0);
  return (
    <>
      <PageHead title="Mis lecturas" intro="Tu avance, página por página" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList label="Estado de lectura" items={STATUSES.map(s => [s, `${s} (${total(s)})`] as const)} />
        {STATUSES.map(s => <TabsContent key={s} value={s}>
          {!total(s) && <Empty title="Nada por aquí" />}
          <ul className="divide-y">
            {lists[s].map(r => { const w = act.workById(lib, r.workId), e = act.editionById(lib, r.editionId), p = percent(r.page, e.pages);
              return <li key={r.id} className="grid grid-cols-[5rem_1fr] items-center gap-x-6 gap-y-4 py-5 md:grid-cols-[6rem_1fr_auto]"><Link to={`/books/${w.id}`} aria-label={`Abrir ${w.title}`}><Cover work={w} edition={e} className="lift" /></Link>
                <div><h2 className="text-2xl"><BookLink id={w.id} tab="lectura">{w.title}</BookLink></h2><p className="mb-3 text-muted">{w.author}</p><div className="max-w-xl"><Progress value={p} label={`Avance de ${w.title}`} /></div>
                  <p className="mt-2 text-sm text-muted">Página {r.page} de {e.pages}, {p} %. {r.start && `Empezaste el ${day(r.start)}.`} {r.end && `Terminaste el ${day(r.end)}.`}</p></div>
                {s !== 'Leído' && <Button className="max-md:col-span-2" onClick={() => show({ kind: 'progress', workId: w.id })}>Actualizar progreso</Button>}</li>; })}
            {s === 'Quiero leer' && wanted.map(w => <li key={w.id} className="flex items-center gap-5 py-4"><Cover work={w} edition={act.editionsOf(lib, w.id)[0]} className="w-16 shrink-0" /><div className="flex-1"><h2 className="text-2xl"><BookLink id={w.id}>{w.title}</BookLink></h2><p className="text-muted">{w.author}</p></div><Button size="sm" onClick={() => show({ kind: 'progress', workId: w.id })}>Empezar</Button></li>)}
          </ul></TabsContent>)}
      </Tabs>
      <Section title="Últimos avances" className="mt-14"><ul className="divide-y border-y">{advances.map(a => { const r = lib.readings.find(x => x.id === a.readingId)!, diff = a.to - a.from;
        return <li key={a.id} className="grid grid-cols-[6.5rem_1fr] gap-x-4 py-3 sm:grid-cols-[8rem_1fr_auto]"><span className="nums text-muted">{day(a.date)}</span><span>{act.workById(lib, r.workId).title}<span className="text-muted">, hasta la página {a.to}</span></span><span className="nums max-sm:col-start-2">{diff < 0 ? 'Corrección: ' : ''}{plural(diff, 'página', 'páginas')}</span></li>; })}</ul></Section>
    </>
  );
}
