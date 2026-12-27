import { createContext, use, useState, type ReactNode } from 'react';
import * as act from '@/data/actions';
import { TODAY } from '@/lib/env';
import { useLibrary, useRun } from '@/data/store';
import type { Acquisition, AlertKind, Condition, Copy, Offer, Series } from '@/data/types';
import { bestOffer, percent, priceOf } from '@/lib/calc';
import { optional, values } from '@/lib/form';
import { clp } from '@/lib/format';
import { useToast } from '@/lib/toast';
import { AddBook } from './AddBook';
import { EditEdition, EditWork } from './BookForms';
import { AddVolumes, EditSeries } from './SeriesForms';
import { Segmented } from './bits';
import { OfferForm } from './OfferForm';
import { Button, Field, Modal } from './ui';

type Open =
  | { kind: 'add' } | { kind: 'progress'; workId: string } | { kind: 'alert'; workId: string }
  | { kind: 'copy'; workId: string; copy?: Copy; acquisition?: Acquisition; editionId?: string }
  | { kind: 'work'; workId: string } | { kind: 'edition'; workId: string; editionId?: string }
  | { kind: 'volumes'; series?: Series; from?: number; to?: number } | { kind: 'series'; series: Series }
  | { kind: 'offer'; workId: string; offer?: Offer }
  | { kind: 'confirm'; title: string; text: string; action: string; run: () => void };
const Context = createContext<{ show: (o: Open) => void }>(null!);
export const useDialogs = () => use(Context);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Open | null>(null);
  const message = useToast();
  const close = () => setOpen(null);
  return (
    <Context value={{ show: setOpen }}>
      {children}
      {open?.kind === 'add' && <AddBook close={close} onVolumes={() => setOpen({ kind: 'volumes' })} onOwned={(workId, editionId) => setOpen({ kind: 'copy', workId, editionId, acquisition: 'Regalo' })} />}
      {open?.kind === 'volumes' && <AddVolumes {...open} close={close} />}
      {open?.kind === 'series' && <EditSeries series={open.series} close={close} />}
      {open?.kind === 'offer' && <OfferForm workId={open.workId} offer={open.offer} close={close} />}
      {open?.kind === 'work' && <EditWork workId={open.workId} close={close} />}
      {open?.kind === 'edition' && <EditEdition workId={open.workId} editionId={open.editionId} close={close} />}
      {open?.kind === 'progress' && <ProgressForm workId={open.workId} close={close} />}
      {open?.kind === 'alert' && <AlertForm workId={open.workId} close={close} />}
      {open?.kind === 'copy' && <CopyForm {...open} close={close} />}
      {open?.kind === 'confirm' && (
        <Modal open onOpenChange={close} title={open.title} description={open.text}>
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={close}>Cancelar</Button>
            <Button variant="primary" onClick={() => { open.run(); close(); }}>{open.action}</Button>
          </div>
        </Modal>
      )}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-5 z-60 flex justify-center">
        {message && <p className="rounded-[3px] border border-gold bg-ink px-5 py-3 text-bg shadow-2xl">{message}</p>}
      </div>
    </Context>
  );
}

function ProgressForm({ workId, close }: { workId: string; close: () => void }) {
  const lib = useLibrary(), run = useRun(), { show } = useDialogs();
  const work = act.workById(lib, workId), now = act.progressOf(lib, workId);
  const editionId = now?.editionId ?? act.copiesOf(lib, workId)[0]?.editionId ?? act.editionsOf(lib, workId)[0].id, pages = act.editionById(lib, editionId).pages;
  const [page, setPage] = useState(String(now?.page ?? 0));
  const value = Number(page), done = value === pages;
  if (!pages) return (
    <Modal open onOpenChange={close} title="Faltan las páginas" description={`Arcanum necesita el total de páginas de ${work.title} para calcular tu avance.`}>
      <Button variant="primary" onClick={() => show({ kind: 'edition', workId, editionId })}>Completar la edición</Button>
    </Modal>
  );
  return (
    <Modal open onOpenChange={close} title="Actualizar progreso" description={work.title}>
      <form className="grid gap-5" onSubmit={async e => {
        const f = values(e);
        if (await run('setReading', [workId, { page: value, status: f.done ? 'Leído' : 'Leyendo' }], f.done ? `Terminaste ${work.title}` : `Quedaste en la página ${value}`)) close();
      }}>
        <Field label="Página actual" hint={`De ${pages} páginas. Vas en ${percent(value || 0, pages)} %.`}>
          <input className="field" type="number" inputMode="numeric" min={0} max={pages} step={1} required autoFocus value={page} onChange={e => setPage(e.target.value)} />
        </Field>
        <input type="range" aria-label="Página actual" min={0} max={pages} value={value || 0} onChange={e => setPage(e.target.value)} className="w-full accent-[var(--gold)]" />
        {done && <label className="flex items-center gap-3"><input type="checkbox" name="done" defaultChecked className="size-5 accent-[var(--gold)]" />Marcar como leído</label>}
        <Button type="submit" variant="primary">Guardar avance</Button>
      </form>
    </Modal>
  );
}

function AlertForm({ workId, close }: { workId: string; close: () => void }) {
  const lib = useLibrary(), run = useRun();
  const [kind, setKind] = useState<AlertKind>('any'), [condition, setCondition] = useState<Condition>('Nuevo');
  const best = bestOffer(act.offersOf(lib, workId), condition);
  return (
    <Modal open onOpenChange={close} title="Nueva alerta" description={act.workById(lib, workId).title}>
      <form className="grid gap-5" onSubmit={async e => {
        const f = values(e);
        if (await run('saveAlert', [{ workId, kind, condition, value: f.value ? Number(f.value) : null, reference: kind === 'percent' && best ? priceOf(best) : null }], 'Alerta activada')) close();
      }}>
        <Segmented label="Condición" value={condition} onChange={setCondition} options={[{ value: 'Nuevo', label: 'Nuevos' }, { value: 'Usado', label: 'Usados' }]} />
        <p className="text-muted">{best ? <>Mejor precio hoy: <strong className="text-ink">{clp(priceOf(best))}</strong></> : 'Hoy no hay ofertas disponibles en esta condición.'}</p>
        <Field label="Avisarme cuando">
          <select className="field" value={kind} onChange={e => setKind(e.target.value as AlertKind)}>
            <option value="any">Baje de precio, aunque sea poco</option>
            {best && <option value="percent">Baje un porcentaje desde el precio de hoy</option>}
            <option value="target">Alcance un precio objetivo</option>
          </select>
        </Field>
        {kind === 'percent' && <Field label="Porcentaje de baja"><input className="field" name="value" type="number" min={1} max={99} defaultValue={10} required /></Field>}
        {kind === 'target' && <Field label="Precio objetivo, en pesos"><input className="field" name="value" type="number" min={1} step={1} required /></Field>}
        <Button type="submit" variant="primary">Activar alerta</Button>
      </form>
    </Modal>
  );
}

function CopyForm({ workId, copy, editionId, acquisition = 'Compra', close }: { workId: string; copy?: Copy; editionId?: string; acquisition?: Acquisition; close: () => void }) {
  const lib = useLibrary(), run = useRun();
  const work = act.workById(lib, workId), editions = act.editionsOf(lib, workId);
  const best = bestOffer(act.offersOf(lib, workId), 'Nuevo');
  const buying = (copy?.acquisition ?? acquisition) === 'Compra';
  const [kind, setKind] = useState<Acquisition>(copy?.acquisition ?? acquisition);
  const [price, setPrice] = useState(String(copy ? copy.price ?? '' : best ? priceOf(best) : ''));
  const [shipping, setShipping] = useState(String(copy ? copy.shipping ?? '' : best?.shipping ?? ''));
  return (
    <Modal open onOpenChange={close} title={copy ? 'Editar ejemplar' : buying ? 'Registrar compra' : 'Agregar a mi biblioteca'}
      description={buying && !copy ? `${work.title} saldrá de tu wishlist y entrará en tu biblioteca.` : work.title}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async e => {
        const f = values(e), isBuy = kind === 'Compra';
        const saved = await run('saveCopy', [{
          id: copy?.id, editionId: f.edition, acquisition: kind, condition: f.condition as Condition, date: f.date,
          storeId: isBuy ? f.store : null, price: isBuy ? Number(price) : null, shipping: isBuy ? optional(shipping) : null,
        }], copy ? 'Cambios guardados' : `${work.title} ya está en tu biblioteca`);
        if (saved) close();
      }}>
        <div className="sm:col-span-2"><Field label="Edición">
          <select className="field" name="edition" defaultValue={copy?.editionId ?? editionId ?? best?.editionId}>
            {editions.map(e => <option key={e.id} value={e.id}>{[e.publisher || 'Editorial sin dato', e.format !== 'Sin dato' && e.format, e.isbn && `ISBN ${e.isbn}`].filter(Boolean).join(', ')}</option>)}
          </select>
        </Field></div>
        <Field label="Cómo llegó"><select className="field" value={kind} onChange={e => setKind(e.target.value as Acquisition)}>
          {(buying && !copy ? ['Compra'] : ['Compra', 'Regalo', 'Otro']).map(v => <option key={v}>{v}</option>)}
        </select></Field>
        <Field label="Condición"><select className="field" name="condition" defaultValue={copy?.condition}><option>Nuevo</option><option>Usado</option></select></Field>
        <Field label="Fecha"><input className="field" name="date" type="date" max={TODAY} defaultValue={copy?.date ?? TODAY} required /></Field>
        {kind === 'Compra' && <>
          <Field label="Librería"><select className="field" name="store" defaultValue={copy?.storeId ?? best?.storeId}>{lib.stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Precio pagado"><input className="field" type="number" min={0} step={1} required value={price} onChange={e => setPrice(e.target.value)} /></Field>
          <Field label="Despacho" hint="Déjalo vacío si no lo sabes."><input className="field" type="number" min={0} step={1} value={shipping} onChange={e => setShipping(e.target.value)} /></Field>
          <p className="border-t pt-4 text-lg sm:col-span-2">Total pagado: <strong className="serif-num ml-1 text-2xl">{clp(Number(price) + Number(shipping))}</strong>{shipping === '' && <span className="text-base text-muted"> sin despacho registrado</span>}</p>
        </>}
        <Button type="submit" variant="primary" className="sm:col-span-2">{copy ? 'Guardar cambios' : buying ? 'Registrar compra' : 'Agregar'}</Button>
      </form>
    </Modal>
  );
}
