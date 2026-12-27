import { useState } from 'react';
import { PageHead, Progress, Section } from '@/components/bits';
import { Bars, count, Ranking } from '@/components/Chart';
import { Field } from '@/components/ui';
import * as act from '@/data/actions';
import { TODAY } from '@/lib/env';
import { useLibrary } from '@/data/store';
import { pagesIn, percent, spentIn } from '@/lib/calc';
import { clp, MONTHS, num, plural } from '@/lib/format';

const HALVES = { all: [0, 12], h1: [0, 6], h2: [6, 12] } as const;
export default function Statistics() {
  const lib = useLibrary(), [year, setYear] = useState(TODAY.slice(0, 4)), [part, setPart] = useState<keyof typeof HALVES>('all');
  const years = [...new Set([TODAY.slice(0, 4), ...lib.advances.map(a => a.date.slice(0, 4)), ...lib.copies.map(c => c.date.slice(0, 4))])].sort().reverse();
  const keys = MONTHS.map((label, i) => ({ label, key: `${year}-${String(i + 1).padStart(2, '0')}` })).slice(...HALVES[part]);
  const inside = (d: string | null) => d !== null && keys.some(k => d.startsWith(k.key));
  const months = (f: (key: string) => number) => keys.map(k => ({ label: k.label, value: f(k.key) }));
  const read = lib.readings.filter(r => inside(r.end)), works = read.map(r => act.workById(lib, r.workId)), pages = keys.reduce((s, k) => s + pagesIn(lib.advances, k.key), 0);
  const average = read.length ? Math.round(read.reduce((s, r) => s + act.editionById(lib, r.editionId).pages, 0) / read.length) : 0, g = lib.settings;
  const drawn = read.filter(r => act.workById(lib, r.workId).kind !== 'Libro').length, novels = read.length - drawn, some = lib.works.some(w => w.kind !== 'Libro');
  const owned = lib.copies.filter(c => inside(c.date));
  return (
    <>
      <PageHead title="Estadísticas" intro={`${plural(novels, 'libro leído', 'libros leídos')}${drawn ? `, ${plural(drawn, 'manga o cómic', 'mangas y cómics')}` : ''} y ${plural(pages, 'página', 'páginas')} en el período${average ? `. Tus lecturas tienen ${num(average)} páginas en promedio` : ''}`}>
        <Field label="Año"><select className="field min-w-28" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field>
        <Field label="Período"><select className="field" value={part} onChange={e => setPart(e.target.value as keyof typeof HALVES)}><option value="all">Todo el año</option><option value="h1">Enero a junio</option><option value="h2">Julio a diciembre</option></select></Field></PageHead>
      <div className="grid gap-x-14 gap-y-14 lg:grid-cols-2">
        <Section title="Páginas leídas por mes" className="lg:col-span-2"><Bars unit="Páginas" rows={months(k => pagesIn(lib.advances, k))} /></Section>
        <Section title="Libros leídos por mes"><Bars unit="Libros" rows={months(k => act.finished(lib, k).length)} /></Section>
        {some && <Section title="Mangas y cómics leídos por mes"><Bars unit="Tomos" rows={months(k => act.finished(lib, k, true).length)} /></Section>}
        <Section title="Libros adquiridos por mes"><Bars unit="Ejemplares" rows={months(k => lib.copies.filter(c => c.date.startsWith(k)).length)} /></Section>
        <Section title="Evolución de gastos"><Bars unit="Gasto" format={clp} rows={months(k => spentIn(lib.copies, k))} /></Section>
        <Section title={`Metas de ${year}`}>{year === TODAY.slice(0, 4) ? <div className="grid gap-7 pt-3">{([['Libros', act.finished(lib, year).length, g.goalBooks], ['Páginas', pagesIn(lib.advances, year), g.goalPages]] as const).map(([k, v, goal]) => <div key={k}><p className="mb-2 flex justify-between"><span>{k}</span><span className="nums">{num(v)} de {num(goal)}, {percent(v, goal)} %</span></p><Progress value={percent(v, goal)} label={`Meta de ${k.toLowerCase()}`} /></div>)}</div> : <p className="text-muted">No registraste metas para este año.</p>}</Section>
        <Section title="Autores más leídos"><Ranking rows={count(works.map(w => w.author))} /></Section>
        <Section title="Géneros más leídos"><Ranking rows={count(works.map(w => w.genre))} /></Section>
        <Section title="Estados de lectura, hoy"><Ranking rows={count(lib.works.map(w => act.readingOf(lib, w.id)?.status).filter(s => s !== undefined))} /></Section>
        <Section title="Formatos adquiridos"><Ranking rows={count(owned.map(c => act.editionById(lib, c.editionId).format))} /></Section>
        <Section title="Libros leídos por año" className="lg:col-span-2"><Ranking rows={years.map(y => ({ label: y, value: act.finished(lib, y).length }))} /></Section>
        {some && <Section title="Mangas y cómics leídos por año" className="lg:col-span-2"><Ranking rows={years.map(y => ({ label: y, value: act.finished(lib, y, true).length }))} /></Section>}
      </div>
    </>
  );
}
