import type { Settings } from '@/data/types';
import { Section } from './bits';
import { Field } from './ui';

/** Campos compartidos por la configuración inicial y la pantalla Configuración. */
export function SettingsFields({ s }: { s: Settings }) {
  return (
    <>
      <Section title="Tus datos" className="mb-10"><div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre"><input className="field" name="name" defaultValue={s.name} maxLength={60} autoComplete="given-name" /></Field>
        <Field label="Comuna de despacho" hint="Tu referencia al anotar despachos."><input className="field" name="comuna" defaultValue={s.comuna} maxLength={60} /></Field></div></Section>
      <Section title="Metas y presupuesto" className="mb-10"><div className="grid gap-4 sm:grid-cols-3">
        <Field label="Libros al año"><input className="field" name="goalBooks" type="number" min={1} step={1} required defaultValue={s.goalBooks} /></Field>
        <Field label="Páginas al año"><input className="field" name="goalPages" type="number" min={1} step={1} required defaultValue={s.goalPages} /></Field>
        <Field label="Presupuesto mensual" hint="En pesos."><input className="field" name="budget" type="number" min={0} step={1} required defaultValue={s.budget} /></Field></div></Section>
      <Section title="Alertas" className="mb-8"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="autoAlert" defaultChecked={s.autoAlert} className="shrink-0 size-5 accent-[var(--gold)]" />Al agregar un libro a la wishlist, avisarme de cualquier bajada</label></Section>
    </>
  );
}
export function readSettings(form: HTMLFormElement): Partial<Settings> {
  const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
  return { name: f.name.trim(), comuna: f.comuna.trim(), goalBooks: Number(f.goalBooks), goalPages: Number(f.goalPages), budget: Number(f.budget), autoAlert: 'autoAlert' in f, onboarded: true };
}
