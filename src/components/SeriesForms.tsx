import { useState } from 'react';
import { useNavigate } from 'react-router';
import * as act from '@/data/actions';
import { LIBRARY_KEY, queryClient, useLibrary, useRun } from '@/data/store';
import type { Batch, Condition, Format, Library, Series, WorkKind } from '@/data/types';
import { TODAY } from '@/lib/env';
import { optional, values } from '@/lib/form';
import { plural } from '@/lib/format';
import { FORMATS, KINDS } from './BookForms';
import { Button, Field, Modal } from './ui';

const LIMIT = 200;
/** Registra varios tomos de una serie a la vez. */
export function AddVolumes({ series, from, to, close }: { series?: Series; from?: number; to?: number; close: () => void }) {
  const lib = useLibrary(), run = useRun(), go = useNavigate(), [place, setPlace] = useState<Batch['place']>('wishlist'), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [first, setFirst] = useState(String(from ?? 1)), [last, setLast] = useState(String(to ?? '')), count = Number(last) - Number(first) + 1;
  // Los tomos nuevos parten con los datos del último registrado.
  const work = series && act.volumesOf(lib, series).at(-1), edition = work && act.editionsOf(lib, work.id)[0];
  return (
    <Modal open onOpenChange={close} wide title="Agregar varios tomos" description={series ? series.title : 'Registra una serie completa o la parte que te interesa.'}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async e => {
        const f = values(e);
        if (count < 1) return setError('El primer tomo debe ser menor que el último.');
        if (count > LIMIT) return setError(`Agrega como máximo ${LIMIT} tomos a la vez.`);
        const batch: Batch = {
          series: series?.title ?? f.series.trim(), kind: series?.kind ?? f.kind as WorkKind, from: Number(first), to: Number(last), total: optional(f.total), author: f.author.trim(), genre: f.genre.trim() || 'Sin género',
          publisher: f.publisher.trim(), format: f.format as Format, pages: Number(f.pages), place, condition: (f.condition ?? 'Nuevo') as Condition, date: f.date ?? TODAY,
        };
        setBusy(true); setError(null);
        if (!await run('addVolumes', [batch], `${plural(count, 'tomo', 'tomos')} de ${batch.series}: listo`)) return setBusy(false);
        const saved = act.seriesOf(queryClient.getQueryData<Library>(LIBRARY_KEY)!, { ...batch, volume: null });
        close();
        if (saved) void go(`/series/${saved.id}`);
      }}>
        {!series && <>
          <Field label="Serie"><input className="field" name="series" list="series" autoComplete="off" required autoFocus pattern=".*\S.*" /></Field>
          <datalist id="series">{lib.series.map(s => <option key={s.id} value={s.title} />)}</datalist>
          <Field label="Tipo"><select className="field" name="kind" defaultValue="Manga">{KINDS.map(x => <option key={x}>{x}</option>)}</select></Field>
        </>}
        <Field label="Del tomo"><input className="field" type="number" min={0} max={2000} step={1} required value={first} onChange={e => setFirst(e.target.value)} /></Field>
        <Field label="Al tomo"><input className="field" type="number" min={0} max={2000} step={1} required value={last} onChange={e => setLast(e.target.value)} /></Field>
        <Field label="Tomos de la serie" hint="En total. Vacío si no lo sabes."><input className="field" name="total" type="number" min={1} max={2000} step={1} defaultValue={series?.total ?? ''} /></Field>
        <Field label="Autor" hint="Si son varios, sepáralos con comas."><input className="field" name="author" required pattern=".*\S.*" defaultValue={work?.author} /></Field>
        <Field label="Género"><input className="field" name="genre" defaultValue={work?.genre === 'Sin género' ? '' : work?.genre} /></Field>
        <Field label="Editorial"><input className="field" name="publisher" defaultValue={edition?.publisher} /></Field>
        <Field label="Formato"><select className="field" name="format" defaultValue={edition?.format ?? 'Tapa blanda'}>{FORMATS.map(x => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Páginas por tomo" hint="Hacen falta para registrar tu lectura."><input className="field" name="pages" type="number" min={1} step={1} defaultValue={edition?.pages || ''} /></Field>
        <Field label="Qué hago con ellos"><select className="field" value={place} onChange={e => setPlace(e.target.value as Batch['place'])}>
          <option value="wishlist">Agregar a la wishlist</option><option value="library">Ya los tengo</option><option value="none">Solo registrarlos</option></select></Field>
        {place === 'library' && <>
          <Field label="Condición"><select className="field" name="condition"><option>Nuevo</option><option>Usado</option></select></Field>
          <Field label="Desde cuándo los tienes" hint="Una fecha aproximada sirve."><input className="field" name="date" type="date" max={TODAY} defaultValue={TODAY} required /></Field></>}
        <p className="text-sm text-muted sm:col-span-2">Los tomos que ya registraste no se repiten.{place === 'library' && ' Entran sin precio pagado. Puedes anotarlo después en cada ejemplar.'}</p>
        {error && <p role="alert" className="text-wine sm:col-span-2">{error}</p>}
        <Button type="submit" variant="primary" className="sm:col-span-2" disabled={busy}>{busy ? 'Guardando' : last !== '' && count > 0 ? `Agregar ${plural(count, 'tomo', 'tomos')}` : 'Agregar'}</Button>
      </form>
    </Modal>
  );
}

export function EditSeries({ series, close }: { series: Series; close: () => void }) {
  const run = useRun(), [busy, setBusy] = useState(false);
  return (
    <Modal open onOpenChange={close} title="Editar serie" description="El nombre y el tipo cambian en todos sus tomos.">
      <form className="grid gap-4" onSubmit={async e => {
        const f = values(e); setBusy(true);
        if (await run('saveSeries', [{ id: series.id, title: f.title.trim(), kind: f.kind as WorkKind, total: optional(f.total) }], 'Cambios guardados')) close(); else setBusy(false);
      }}>
        <Field label="Nombre"><input className="field" name="title" required pattern=".*\S.*" defaultValue={series.title} /></Field>
        <Field label="Tipo"><select className="field" name="kind" defaultValue={series.kind}>{KINDS.map(x => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Tomos de la serie" hint="En total. Vacío si no lo sabes."><input className="field" name="total" type="number" min={1} max={2000} step={1} defaultValue={series.total ?? ''} /></Field>
        <Button type="submit" variant="primary" disabled={busy}>Guardar cambios</Button>
      </form>
    </Modal>
  );
}
