import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Flourish } from '@/art/Emblem';
import type { Status } from '@/data/types';
import { cn } from '@/lib/cn';
import { clp } from '@/lib/format';

export function PageHead({ title, intro, children }: { title: string; intro?: string; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div><h1>{title}</h1>{intro && <p className="mt-1.5 max-w-[62ch] text-muted">{intro}</p>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}
export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-14 text-center">
      <Flourish className="mx-auto mb-5 w-56 text-gold" /><h2>{title}</h2>
      <div className="mx-auto mt-2 max-w-[52ch] text-muted">{children}</div>
    </div>
  );
}
export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-raised">
      <div className="h-full rounded-full bg-gold transition-[width] duration-700" style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}
export function Drop({ before, after }: { before: number | null; after: number }) {
  if (before === null || before === after) return null;
  const p = Math.round(Math.abs(after - before) / before * 100), down = after < before;
  return <span className={cn('nums whitespace-nowrap', down ? 'text-good' : 'text-wine')}>{down ? '↓ Bajó' : '↑ Subió'} {p} %</span>;
}
export const Price = ({ value, className }: { value: number; className?: string }) => <span className={cn('serif-num text-2xl', className)}>{clp(value)}</span>;

const MARK: Record<Status, string> = { 'Quiero leer': '☾', Leyendo: '✦', Leído: '☀', Pausado: '◐', Abandonado: '✕' };
export const StatusMark = ({ status }: { status: Status }) => <span className="whitespace-nowrap"><span className="mr-1.5 text-gold" aria-hidden="true">{MARK[status]}&#xFE0E;</span>{status}</span>;
export const BookLink = ({ id, tab, children, className }: { id: string; tab?: string; children: ReactNode; className?: string }) =>
  <Link to={`/books/${id}${tab ? `?tab=${tab}` : ''}`} className={cn('hover:text-gold', className)}>{children}</Link>;

/** Botones de elección única, como cuadrícula o lista. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; icon?: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit rounded-[3px] border">
      {options.map(o => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className="flex min-h-10 items-center gap-2 border-r px-3 text-sm text-muted last:border-0 hover:text-ink aria-pressed:bg-plum aria-pressed:text-on-plum [&_svg]:size-4">{o.icon}{o.label}</button>
      ))}
    </div>
  );
}
