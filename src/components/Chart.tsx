import type { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { day, num } from '@/lib/format';

const axis = { stroke: 'var(--line)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false } as const;
const short = (n: number) => n >= 1000 ? `${num(Math.round(n / 1000))} mil` : num(n);
type Row = { label: string; value: number };

function Tip({ active, payload, label, format }: { active?: boolean; payload?: readonly { value?: unknown }[]; label?: unknown; format: (n: number) => string }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-[3px] border border-gold bg-surface px-3 py-2 shadow-xl"><strong className="nums block">{format(Number(payload[0].value))}</strong><span className="text-sm text-muted">{String(label)}</span></div>;
}
/** Todo gráfico incluye sus datos en una tabla. */
function WithTable({ rows, unit, format, children }: { rows: Row[]; unit: string; format: (n: number) => string; children: ReactNode }) {
  return (
    <figure>{children}
      <details className="mt-2 text-sm"><summary className="w-fit py-1 text-muted hover:text-ink">Ver datos en tabla</summary>
        <div className="relative mt-1 max-h-64 overflow-auto"><table><thead><tr><th scope="col">Período</th><th scope="col">{unit}</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.label}><td>{r.label}</td><td>{format(r.value)}</td></tr>)}</tbody></table></div></details>
    </figure>
  );
}
export function Bars({ rows, unit, format = num, limit }: { rows: Row[]; unit: string; format?: (n: number) => string; limit?: number }) {
  return (
    <WithTable rows={rows} unit={unit} format={format}>
      <div className="h-56" role="img" aria-label={`${unit}: ${rows.map(r => `${r.label} ${format(r.value)}`).join(', ')}`}>
        <ResponsiveContainer><BarChart data={rows} margin={{ top: 12, right: 4, left: 0, bottom: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeOpacity={.5} />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" /><YAxis {...axis} axisLine={false} width={48} allowDecimals={false} tickFormatter={short} domain={[0, (max: number) => Math.max(max, limit ?? 0, 1)]} />
          <Tooltip cursor={{ fill: 'var(--raised)', opacity: .5 }} content={p => <Tip {...p} format={format} />} />
          {limit && <ReferenceLine y={limit} stroke="var(--wine)" strokeDasharray="5 4" label={{ value: `Presupuesto ${format(limit)}`, fill: 'var(--muted)', fontSize: 12, position: 'insideTopLeft', dy: -16 }} />}
          <Bar dataKey="value" fill="var(--chart)" radius={[4, 4, 0, 0]} maxBarSize={26} />
        </BarChart></ResponsiveContainer>
      </div>
    </WithTable>
  );
}
export function PriceLine({ points, format }: { points: { date: string; price: number }[]; format: (n: number) => string }) {
  const rows = points.map(p => ({ label: day(p.date), value: p.price }));
  const changes = rows.filter((r, i) => !i || r.value !== rows[i - 1].value);
  return (
    <WithTable rows={changes} unit="Mejor precio desde esa fecha" format={format}>
      <div className="h-72" role="img" aria-label={`Mejor precio: ${changes.map(r => `${r.label} ${format(r.value)}`).join(', ')}`}>
        <ResponsiveContainer><LineChart data={rows} margin={{ top: 12, right: 12, left: 0, bottom: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeOpacity={.5} />
          <XAxis dataKey="label" {...axis} minTickGap={50} /><YAxis {...axis} axisLine={false} width={64} tickFormatter={format} domain={[(min: number) => Math.max(0, Math.ceil(min / 4000) * 4000 - 4000), (max: number) => Math.floor(max / 4000) * 4000 + 4000]} />
          <Tooltip cursor={{ stroke: 'var(--gold)', strokeDasharray: '3 3' }} content={p => <Tip {...p} format={format} />} />
          <Line type="stepAfter" dataKey="value" stroke="var(--chart)" strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} />
        </LineChart></ResponsiveContainer>
      </div>
    </WithTable>
  );
}
/** Comparación de magnitudes con etiqueta y valor visibles. */
export function Ranking({ rows, format = num }: { rows: Row[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map(r => r.value));
  if (!rows.length) return <p className="text-muted">Aún no hay datos en este período.</p>;
  return (
    <ul className="grid gap-3.5">{rows.toSorted((a, b) => b.value - a.value).map(r => (
      <li key={r.label}><div className="mb-1 flex justify-between gap-3"><span>{r.label}</span><span className="nums">{format(r.value)}</span></div>
        <div className="h-2"><div className="h-full rounded-r-[4px] bg-[var(--chart)]" style={{ width: `${r.value / max * 100}%` }} /></div></li>
    ))}</ul>
  );
}
export const count = (labels: string[]): Row[] => Object.entries(Object.groupBy(labels, l => l)).map(([label, v]) => ({ label, value: v!.length }));
