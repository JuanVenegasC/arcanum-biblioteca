import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import * as act from '@/data/actions';
import { linkPrice } from '@/data/prices';
import { LIBRARY_KEY, useLibrary, useRun } from '@/data/store';
import type { Condition, Offer } from '@/data/types';
import { priceOf } from '@/lib/calc';
import { DEMO } from '@/lib/env';
import { strayIsbn } from '@/lib/catalog';
import { optional, values } from '@/lib/form';
import { toast } from '@/lib/toast';
import { Segmented } from './bits';
import { Button, Field, Modal } from './ui';

const STOCK = [['si', 'Con stock', true], ['no', 'Agotado', false], ['', 'No lo sé', null]] as const;

export function OfferForm({ workId, offer, close }: { workId: string; offer?: Offer; close: () => void }) {
  const lib = useLibrary(), run = useRun(), client = useQueryClient(), work = act.workById(lib, workId);
  const [way, setWay] = useState<'link' | 'hand'>(offer || DEMO ? 'hand' : 'link'), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const readable = lib.stores.filter(s => s.mode !== 'manual').map(s => s.name), linked = way === 'link';
  return (
    <Modal open onOpenChange={close} wide={!linked} title={offer ? 'Editar precio' : 'Agregar precio'} description={work.title}>
      {!offer && !DEMO && <Segmented label="Forma de agregar" value={way} onChange={v => { setWay(v); setError(null); }} options={[{ value: 'link', label: 'Con el enlace' }, { value: 'hand', label: 'A mano' }]} />}
      <form className={linked ? 'mt-5 grid gap-4' : 'mt-5 grid gap-4 sm:grid-cols-2'} onSubmit={async e => {
        const f = values(e); setBusy(true); setError(null);
        if (linked) {
          const result = await linkPrice(lib, f.edition, f.url);
          if ('error' in result) { setError(result.error); return setBusy(false); }
          await client.invalidateQueries({ queryKey: LIBRARY_KEY });
          toast(result.done);
          return close();
        }
        const other = strayIsbn(f.url.trim(), act.editionById(lib, f.edition).isbn);
        if (other) { setError(`Ese enlace es de otra edición, con ISBN ${other}. Elige esa edición, o agrégala «Con el enlace».`); return setBusy(false); }
        const saved = await run('saveOffer', [{
          id: offer?.id ?? '', editionId: f.edition, storeId: f.store, condition: f.condition as Condition, listPrice: optional(f.list), shipping: optional(f.shipping),
          inStock: STOCK.find(([k]) => k === f.stock)![2], url: f.url.trim() || null,
        }, Number(f.price)], offer ? 'Precio actualizado' : 'Precio agregado');
        if (saved) close(); else setBusy(false);
      }}>
        <div className="sm:col-span-full"><Field label="Edición"><select className="field" name="edition" defaultValue={offer?.editionId} key={way}>
          {act.editionsOf(lib, workId).map(e => <option key={e.id} value={e.id}>{[e.publisher || 'Editorial sin dato', e.format !== 'Sin dato' && e.format, e.isbn && `ISBN ${e.isbn}`].filter(Boolean).join(', ')}</option>)}</select></Field></div>
        {linked ? <Field label="Enlace del libro en la librería" hint={`Funciona con ${readable.length} librerías. La lista está en Configuración, en Precios.`}><input className="field" name="url" type="url" required placeholder="https://" onChange={() => setError(null)} /></Field> : <>
          <Field label="Librería"><select className="field" name="store" defaultValue={offer?.storeId}>{lib.stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Condición"><select className="field" name="condition" defaultValue={offer?.condition}><option>Nuevo</option><option>Usado</option></select></Field>
          <Field label="Precio del libro"><input className="field" name="price" type="number" min={1} step={1} required defaultValue={offer && priceOf(offer)} /></Field>
          <Field label="Precio normal" hint="Solo si está en oferta."><input className="field" name="list" type="number" min={1} step={1} defaultValue={offer?.listPrice ?? ''} /></Field>
          <Field label="Despacho" hint="Déjalo vacío si no lo sabes. 0 es gratis."><input className="field" name="shipping" type="number" min={0} step={1} defaultValue={offer?.shipping ?? ''} /></Field>
          <Field label="Stock"><select className="field" name="stock" defaultValue={offer ? STOCK.find(s => s[2] === offer.inStock)![0] : 'si'}>{STOCK.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></Field>
          <div className="sm:col-span-full"><Field label="Enlace" hint="Opcional."><input className="field" name="url" type="url" pattern="https://.*" placeholder="https://" defaultValue={offer?.url ?? ''} /></Field></div>
        </>}
        {error && <p role="alert" className="text-wine sm:col-span-full">{error}</p>}
        <Button type="submit" variant="primary" className="sm:col-span-full" disabled={busy}>{busy ? linked ? 'Leyendo la página…' : 'Guardando…' : offer ? 'Guardar cambios' : 'Agregar precio'}</Button>
      </form>
    </Modal>
  );
}
