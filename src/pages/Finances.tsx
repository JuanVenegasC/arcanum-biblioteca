import { Pencil, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { BookLink, PageHead, Progress, Section } from '@/components/bits';
import { Bars, Ranking } from '@/components/Chart';
import { useDialogs } from '@/components/Dialogs';
import { Button, Field } from '@/components/ui';
import * as act from '@/data/actions';
import { TODAY } from '@/lib/env';
import { useLibrary } from '@/data/store';
import { paid, spentIn } from '@/lib/calc';
import { clp, day, MONTHS, MONTHS_LONG } from '@/lib/format';

export default function Finances() {
  const lib = useLibrary(), { show } = useDialogs(), month = TODAY.slice(0, 7), budget = lib.settings.budget, spent = spentIn(lib.copies, month), left = budget - spent;
  const buys = lib.copies.filter(c => c.acquisition === 'Compra').toSorted((a, b) => b.date.localeCompare(a.date));
  const years = [...new Set([TODAY.slice(0, 4), ...buys.map(c => c.date.slice(0, 4))])].sort().reverse(), [year, setYear] = useState(years[0]);
  const inYear = buys.filter(c => c.date.startsWith(year)), sum = (v: typeof buys) => v.reduce((s, c) => s + paid(c), 0);
  const stores = [...new Set(inYear.map(c => c.storeId))].map(id => ({ label: lib.stores.find(s => s.id === id)!.name, value: sum(inYear.filter(c => c.storeId === id)) }));
  const facts = [[`Gasto en ${year}`, sum(inYear)], ['Promedio por libro, sin despacho', inYear.length ? Math.round(inYear.reduce((s, c) => s + c.price!, 0) / inYear.length) : 0], [`Despachos en ${year}`, inYear.reduce((s, c) => s + (c.shipping ?? 0), 0)], ['Valor de compra de toda la biblioteca', buys.reduce((s, c) => s + c.price!, 0)]] as const;
  return (
    <>
      <PageHead title="Finanzas" intro="Lo que inviertes en libros, con despacho incluido" />
      <section className="panel bound grain mb-14 p-7 sm:p-10"><h2 className="mb-4 capitalize">{MONTHS_LONG[Number(month.slice(5)) - 1]}</h2>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><p><span className="serif-num text-6xl">{clp(Math.abs(left))}</span><span className="block text-lg text-muted">{left < 0 ? 'sobre el presupuesto' : 'disponibles'}</span></p><p className="nums sm:text-right">{clp(spent)} gastados<span className="block text-muted">de {clp(budget)}, {budget ? Math.round(spent / budget * 100) : 0} % utilizado</span></p></div>
        <Progress value={budget ? Math.round(spent / budget * 100) : 0} label="Presupuesto utilizado" />
        {left < 0 && <p role="alert" className="mt-4 flex items-center gap-2 text-wine"><TriangleAlert className="size-5" />Superaste el presupuesto de este mes.</p>}</section>
      <div className="mb-6 w-36"><Field label="Año"><select className="field" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field></div>
      <div className="mb-14 grid gap-12 lg:grid-cols-[1.6fr_1fr]">
        <Section title="Gastos por mes"><Bars unit="Gasto" format={clp} limit={budget || undefined} rows={MONTHS.map((label, i) => ({ label, value: spentIn(lib.copies, `${year}-${String(i + 1).padStart(2, '0')}`) }))} /></Section>
        <div className="grid content-start gap-10"><dl className="divide-y border-y">{facts.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 py-3"><dt className="text-muted">{k}</dt><dd className="serif-num text-xl">{clp(v)}</dd></div>)}</dl><Section title="Por librería"><Ranking rows={stores} format={clp} /></Section></div>
      </div>
      <Section title="Historial de compras"><div className="relative overflow-x-auto"><table className="min-w-[44rem]"><thead><tr>{['Fecha', 'Libro', 'Librería', 'Precio', 'Despacho', 'Total'].map(h => <th key={h} scope="col">{h}</th>)}<th><span className="sr-only">Editar</span></th></tr></thead>
        <tbody>{buys.map(c => { const e = act.editionById(lib, c.editionId), w = act.workById(lib, e.workId); return <tr key={c.id}><td>{day(c.date)}</td><td><BookLink id={w.id}>{w.title}</BookLink><span className="block text-sm text-muted">{e.publisher}, {c.condition.toLowerCase()}</span></td><td>{lib.stores.find(s => s.id === c.storeId)?.name}</td><td>{clp(c.price ?? 0)}</td><td>{c.shipping === null ? 'Sin dato' : clp(c.shipping)}</td><td><strong>{clp(paid(c))}</strong></td><td><Button size="sm" variant="ghost" className="px-2" aria-label={`Editar compra de ${w.title}`} onClick={() => show({ kind: 'copy', workId: w.id, copy: c })}><Pencil /></Button></td></tr>; })}</tbody></table></div></Section>
    </>
  );
}
