import { ImagePlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import * as act from '@/data/actions';
import { discardCover, uploadCover } from '@/data/covers';
import { useLibrary, useRun } from '@/data/store';
import type { Edition, Format, Library, Work, WorkKind } from '@/data/types';
import { validIsbn13 } from '@/lib/calc';
import { toIsbn13 } from '@/lib/catalog';
import { optional, values } from '@/lib/form';
import { toast } from '@/lib/toast';
import { Cover } from './Cover';
import { Button, Field, Modal } from './ui';

export type CoverChoice = { url: string | null; file: File | null };
type Draft = Partial<Omit<Edition, 'id' | 'workId'>>;

export const KINDS: WorkKind[] = ['Libro', 'Manga', 'Cómic'];
export const FORMATS: Format[] = ['Tapa blanda', 'Tapa dura', 'Bolsillo', 'Sin dato'];
export const KindField = ({ value }: { value?: WorkKind }) => <Field label="Tipo"><select className="field" name="kind" defaultValue={value ?? 'Libro'}>{KINDS.map(x => <option key={x}>{x}</option>)}</select></Field>;
export function WorkFields({ work }: { work?: Partial<Work> }) {
  const lib = useLibrary(), [volume, setVolume] = useState(String(work?.volume ?? ''));
  return <>
    <Field label="Título"><input className="field" name="title" required pattern=".*\S.*" defaultValue={work?.title} autoFocus={!work} /></Field>
    <Field label="Autor" hint="Si son varios, sepáralos con comas."><input className="field" name="author" required pattern=".*\S.*" defaultValue={work?.author} /></Field>
    <Field label="Género"><input className="field" name="genre" defaultValue={work?.genre === 'Sin género' ? '' : work?.genre} /></Field>
    <KindField value={work?.kind} />
    <Field label="Serie" hint="Solo si es parte de una serie o saga."><input className="field" name="series" list="series" autoComplete="off" required={volume !== ''} pattern=".*\S.*" defaultValue={work?.series} /></Field>
    <datalist id="series">{lib.series.map(s => <option key={s.id} value={s.title} />)}</datalist>
    <Field label="Tomo"><input className="field" name="volume" type="number" min={0} max={2000} step={1} value={volume} onChange={e => setVolume(e.target.value)} /></Field>
    <div className="sm:col-span-2"><Field label="Sinopsis"><textarea className="field" name="synopsis" rows={4} defaultValue={work?.synopsis} /></Field></div>
  </>;
}
export const readWork = (f: Record<string, string>) => ({ title: f.title.trim(), author: f.author.trim(), genre: f.genre.trim() || 'Sin género', synopsis: f.synopsis.trim(), kind: f.kind as WorkKind, series: f.series.trim(), volume: optional(f.volume) });

export function EditionFields({ edition, title, cover, setCover }: { edition?: Draft; title: string; cover: CoverChoice; setCover: (c: CoverChoice) => void }) {
  const preview = useMemo(() => cover.file && URL.createObjectURL(cover.file), [cover.file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return <>
    <Field label="Editorial"><input className="field" name="publisher" defaultValue={edition?.publisher} /></Field>
    <Field label="ISBN-13"><input className="field" name="isbn" inputMode="numeric" defaultValue={edition?.isbn ?? ''} /></Field>
    <Field label="Año"><input className="field" name="year" type="number" min={1400} max={2200} step={1} defaultValue={edition?.year ?? ''} /></Field>
    <Field label="Páginas" hint="Hacen falta para registrar tu lectura."><input className="field" name="pages" type="number" min={1} step={1} defaultValue={edition?.pages || ''} /></Field>
    <Field label="Formato"><select className="field" name="format" defaultValue={edition?.format ?? 'Sin dato'}>{FORMATS.map(x => <option key={x}>{x}</option>)}</select></Field>
    <div className="flex items-center gap-4 sm:col-span-2">
      <Cover key={preview ?? cover.url} work={{ id: 'x', title, author: '' }} edition={{ coverUrl: preview ?? cover.url } as Edition} className="w-20 shrink-0" />
      <div className="flex flex-wrap gap-2">
        <Button asChild><label className="cursor-pointer focus-within:outline-2 focus-within:outline-gold"><ImagePlus />{preview || cover.url ? 'Cambiar portada' : 'Subir portada'}
          <input type="file" accept="image/*" className="sr-only" onChange={e => { const file = e.target.files?.[0]; if (file) setCover({ ...cover, file }); e.target.value = ''; }} /></label></Button>
        {(preview || cover.url) && <Button variant="ghost" onClick={() => setCover({ url: null, file: null })}>Quitar</Button>}
      </div>
    </div>
  </>;
}
export const readEdition = (f: Record<string, string>) => ({
  isbn: f.isbn.trim() ? toIsbn13(f.isbn) ?? f.isbn.replace(/[\s-]/g, '') : null, publisher: f.publisher.trim(), year: optional(f.year), pages: Number(f.pages), format: f.format as Format,
});
/** Mensaje de error, o null si el ISBN es válido y no está repetido. */
export function isbnProblem(lib: Library, isbn: string | null, editionId?: string): string | null {
  if (!isbn) return null;
  if (!validIsbn13(isbn)) return 'Ese ISBN-13 no es válido. Revisa los 13 dígitos o déjalo vacío.';
  const same = lib.editions.find(x => x.isbn === isbn && x.id !== editionId);
  return same ? `Ese ISBN ya pertenece a ${act.workById(lib, same.workId).title}.` : null;
}
/** Sube la portada si hay una nueva, guarda, y descarta la que quede sin uso. */
export async function withCover(cover: CoverChoice, old: string | null | undefined, save: (url: string | null) => Promise<boolean>): Promise<boolean> {
  let url = cover.url;
  if (cover.file) {
    try { url = await uploadCover(cover.file); }
    catch (error) { console.error(error); toast('No se pudo subir la portada. Prueba con otra imagen JPG o PNG.'); return false; }
  }
  const saved = await save(url), unused = saved ? old : cover.file ? url : null;
  if (unused && (!saved || unused !== url)) void discardCover(unused);
  return saved;
}

export function EditWork({ workId, close }: { workId: string; close: () => void }) {
  const run = useRun(), work = act.workById(useLibrary(), workId), [busy, setBusy] = useState(false);
  return (
    <Modal open onOpenChange={close} wide title="Editar libro">
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async e => {
        const f = values(e); setBusy(true);
        if (await run('saveWork', [{ id: workId, ...readWork(f) }], 'Cambios guardados')) close(); else setBusy(false);
      }}>
        <WorkFields work={work} />
        <Button type="submit" variant="primary" className="sm:col-span-2" disabled={busy}>Guardar cambios</Button>
      </form>
    </Modal>
  );
}

export function EditEdition({ workId, editionId, close }: { workId: string; editionId?: string; close: () => void }) {
  const lib = useLibrary(), run = useRun(), work = act.workById(lib, workId), old = lib.editions.find(e => e.id === editionId);
  const [cover, setCover] = useState<CoverChoice>({ url: old?.coverUrl ?? null, file: null }), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  return (
    <Modal open onOpenChange={close} wide title={old ? 'Editar edición' : 'Agregar edición'} description={work.title}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async e => {
        const edition = readEdition(values(e)), problem = isbnProblem(lib, edition.isbn, editionId);
        setError(problem);
        if (problem) return;
        setBusy(true);
        if (await withCover(cover, old?.coverUrl, coverUrl => run('saveEdition', [{ ...edition, id: editionId ?? '', workId, coverUrl }], old ? 'Cambios guardados' : 'Edición agregada'))) close(); else setBusy(false);
      }}>
        <EditionFields edition={old} title={work.title} cover={cover} setCover={setCover} />
        {error && <p role="alert" className="text-wine sm:col-span-2">{error}</p>}
        <Button type="submit" variant="primary" className="sm:col-span-2" disabled={busy}>{busy ? 'Guardando' : old ? 'Guardar cambios' : 'Agregar edición'}</Button>
      </form>
    </Modal>
  );
}
