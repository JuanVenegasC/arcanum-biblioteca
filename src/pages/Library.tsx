import { Grid2X2, List, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { BookLink, Empty, PageHead, Section, Segmented, StatusMark } from '@/components/bits';
import { Cover } from '@/components/Cover';
import { KINDS } from '@/components/BookForms';
import { useDialogs } from '@/components/Dialogs';
import { Button, Field, Modal } from '@/components/ui';
import * as act from '@/data/actions';
import { useLibrary, useRun } from '@/data/store';
import type { Status } from '@/data/types';
import { day, plural } from '@/lib/format';

export const STATUSES: Status[] = ['Quiero leer', 'Leyendo', 'Leído', 'Pausado', 'Abandonado'];

export default function Library() {
  const lib = useLibrary(), run = useRun(), { show } = useDialogs();
  const [view, setView] = useState<'grid' | 'list'>('grid'), [f, setF] = useState({ kind: '', author: '', publisher: '', genre: '', status: '', collection: '' }), [adding, setAdding] = useState(false);
  const all = lib.copies.map(copy => { const e = act.editionById(lib, copy.editionId); return { copy, e, work: act.workById(lib, e.workId), status: act.readingOf(lib, e.workId)?.status ?? 'Quiero leer' as Status }; });
  const rows = all.filter(x => (!f.kind || x.work.kind === f.kind) && (!f.author || x.work.author === f.author) && (!f.publisher || x.e.publisher === f.publisher) && (!f.genre || x.work.genre === f.genre) && (!f.status || x.status === f.status)
    && (!f.collection || lib.collections.find(c => c.id === f.collection)?.workIds.includes(x.work.id)));
  const pick = (key: 'author' | 'publisher' | 'genre', label: string, values: string[]) => (
    <Field label={label}><select className="field" value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}><option value="">Todos</option>{[...new Set(values)].filter(Boolean).sort().map(v => <option key={v}>{v}</option>)}</select></Field>);
  const tools = (x: typeof all[number]) => <div className="flex">
    <Button variant="ghost" size="sm" className="px-2.5" aria-label={`Editar ejemplar de ${x.work.title}, ${x.e.publisher}`} onClick={() => show({ kind: 'copy', workId: x.work.id, copy: x.copy })}><Pencil /></Button>
    <Button variant="ghost" size="sm" className="px-2.5" aria-label={`Eliminar ejemplar de ${x.work.title}, ${x.e.publisher}`} onClick={() => show({ kind: 'confirm', title: 'Eliminar ejemplar', text: `Se borrará tu ejemplar de ${x.work.title} (${x.e.publisher}) y su registro de compra. Tus lecturas se conservan.`, action: 'Eliminar ejemplar', run: () => void run('removeCopy', [x.copy.id], 'Ejemplar eliminado') })}><Trash2 /></Button></div>;
  return (
    <>
      <PageHead title="Mi biblioteca" intro={`${plural(lib.copies.length, 'ejemplar', 'ejemplares')} de ${plural(new Set(all.map(x => x.work.id)).size, 'obra', 'obras')} en tus estantes`}>
        <Segmented label="Vista" value={view} onChange={setView} options={[{ value: 'grid', label: 'Estantes', icon: <Grid2X2 /> }, { value: 'list', label: 'Lista', icon: <List /> }]} />
        <Button onClick={() => setAdding(true)}>Agregar ejemplar</Button>
      </PageHead>
      <div className="mb-10 grid grid-cols-2 gap-3 border-y py-4 md:grid-cols-5">
        <Field label="Tipo"><select className="field" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="">Todos</option>{KINDS.map(k => <option key={k}>{k}</option>)}</select></Field>
        {pick('author', 'Autor', all.map(x => x.work.author))}{pick('publisher', 'Editorial', all.map(x => x.e.publisher))}{pick('genre', 'Género', all.map(x => x.work.genre))}
        <Field label="Estado"><select className="field" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="">Todos</option>{STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field>
      </div>
      {!rows.length ? <Empty title={all.length ? 'Ningún ejemplar coincide' : 'Tus estantes están vacíos'}>{all.length > 0 && <Button className="mt-3" onClick={() => setF({ kind: '', author: '', publisher: '', genre: '', status: '', collection: '' })}>Limpiar filtros</Button>}</Empty>
        : view === 'grid' ? <ul className="grid grid-cols-2 gap-y-12 md:grid-cols-4 xl:grid-cols-5">{rows.map(x => (
          <li key={x.copy.id}><div className="shelf flex justify-center px-3 pt-3 sm:px-6"><Link to={`/books/${x.work.id}`} aria-label={`Abrir ${x.work.title}`} className="block w-full max-w-44"><Cover work={x.work} edition={x.e} className="lift" /></Link></div>
            <div className="px-2 pt-6 sm:px-4"><h2 className="text-xl"><BookLink id={x.work.id}>{x.work.title}</BookLink></h2><p className="text-sm text-muted">{x.e.publisher}{x.copy.acquisition === 'Regalo' && ', regalo'}</p><p className="mt-2 text-sm"><StatusMark status={x.status} /></p>{tools(x)}</div></li>))}</ul>
        : <ul className="divide-y border-b">{rows.map(x => (
          <li key={x.copy.id} className="flex items-center gap-4 py-3"><Cover work={x.work} edition={x.e} className="w-12 shrink-0" />
            <div className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[2fr_1.5fr_1fr]"><div><h2 className="text-xl"><BookLink id={x.work.id}>{x.work.title}</BookLink></h2><p className="text-sm text-muted">{x.work.author}</p></div><p className="text-sm">{x.e.publisher}<span className="block text-muted">{x.e.format}, {x.copy.condition.toLowerCase()}, {day(x.copy.date)}</span></p><p className="text-sm"><StatusMark status={x.status} /></p></div>{tools(x)}</li>))}</ul>}
      <Section title="Colecciones" className="mt-16">
        <ul className="grid gap-x-10 md:grid-cols-2">{lib.collections.map(c => (
          <li key={c.id} className="flex items-center gap-4 border-b py-4"><div className="flex w-24 shrink-0">{c.workIds.slice(0, 3).map((w, i) => <Cover key={w} work={act.workById(lib, w)} edition={act.editionsOf(lib, w)[0]} className={i ? '-ml-5 w-11' : 'w-11'} />)}</div>
            <div className="flex-1"><h3>{c.name}</h3><p className="text-sm text-muted">{plural(c.workIds.length, 'obra', 'obras')}</p></div>
            <Button size="sm" aria-pressed={f.collection === c.id} onClick={() => { setF({ ...f, collection: f.collection === c.id ? '' : c.id }); scrollTo({ top: 0 }); }}>{f.collection === c.id ? 'Ver todo' : 'Filtrar'}</Button></li>))}</ul>
        <form className="mt-5 flex max-w-md items-end gap-2" onSubmit={e => { e.preventDefault(); const form = e.currentTarget, name = String(new FormData(form).get('name')).trim(); if (name) void run('addCollection', [name], `Colección ${name} creada`).then(saved => saved && form.reset()); }}>
          <div className="flex-1"><Field label="Nueva colección"><input className="field" name="name" required maxLength={60} /></Field></div><Button type="submit">Crear</Button></form>
        <p className="mt-2 text-sm text-muted">Agrega libros a una colección desde su ficha.</p>
      </Section>
      <Modal open={adding} onOpenChange={setAdding} title="Agregar ejemplar" description="Elige la obra que ya tienes. Puedes registrar varias ediciones.">
        <ul className="divide-y">{lib.works.map(w => <li key={w.id} className="flex items-center gap-3 py-2.5"><Cover work={w} edition={act.editionsOf(lib, w.id)[0]} className="w-9 shrink-0" /><span className="flex-1">{w.title}<span className="block text-sm text-muted">{w.author}</span></span>
          <Button size="sm" onClick={() => { setAdding(false); show({ kind: 'copy', workId: w.id, acquisition: 'Regalo' }); }}>Elegir<span className="sr-only"> {w.title}</span></Button></li>)}</ul>
      </Modal>
    </>
  );
}
