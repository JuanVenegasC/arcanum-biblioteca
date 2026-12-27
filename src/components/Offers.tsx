import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import * as act from '@/data/actions';
import { moveOffer } from '@/data/prices';
import { useLibrary, useRun } from '@/data/store';
import type { Condition, Offer } from '@/data/types';
import { addDays, bestOffer, bestTotal, priceOf, totalOf } from '@/lib/calc';
import { strayIsbn } from '@/lib/catalog';
import { cn } from '@/lib/cn';
import { DEMO, TODAY } from '@/lib/env';
import { clp, day } from '@/lib/format';
import { useDialogs } from './Dialogs';
import { Button } from './ui';

/** Ofertas de una sola condición, de la más económica a la más cara. Las agotadas van al final. */
export function Offers({ offers, condition }: { offers: Offer[]; condition: Condition }) {
  const lib = useLibrary(), run = useRun(), { show } = useDialogs(), old = addDays(TODAY, -3), [moving, setMoving] = useState(false), best = bestOffer(offers, condition), total = bestTotal(offers, condition);
  const rows = offers.filter(o => o.condition === condition).sort((a, b) => Number(b.inStock !== false) - Number(a.inStock !== false) || priceOf(a) - priceOf(b));
  if (!rows.length) return <p className="py-6 text-muted">No hay ofertas de libros {condition === 'Nuevo' ? 'nuevos' : 'usados'}.</p>;
  return (
    <ul className="grid gap-3">{rows.map(o => {
      const store = lib.stores.find(s => s.id === o.storeId)!, e = act.editionById(lib, o.editionId), t = totalOf(o), p = priceOf(o), other = DEMO ? null : strayIsbn(o.url, e.isbn);
      return (
        <li key={o.id} className={cn('panel grid gap-x-6 gap-y-3 p-5 md:grid-cols-[1.5fr_1fr_1fr_1fr_auto] md:items-center', o === best && 'border-gold shadow-[inset_4px_0_0_var(--gold)]', o.inStock === false && 'opacity-75')}>
          <div><h3>{store.name}</h3><p className="text-sm text-muted">{[e.publisher, e.format !== 'Sin dato' && e.format].filter(Boolean).join(', ')}{e.isbn && <span className="nums block">ISBN {e.isbn}</span>}</p>
            {(o === best || o === total) && <p className="mt-1 text-sm font-medium text-gold">{o === best && <span className="block">✦ Mejor precio</span>}{o === total && <span className="block">✦ Mejor total con despacho</span>}</p>}
            {other && <div className="mt-2 text-sm text-wine"><p>Este enlace es de otra edición, con ISBN <span className="nums">{other}</span>.</p><Button size="sm" className="mt-2" disabled={moving} onClick={async () => { setMoving(true); await moveOffer(lib, o); setMoving(false); }}>{moving ? 'Moviendo…' : 'Mover a su edición'}</Button></div>}</div>
          <p className="max-md:flex max-md:items-baseline max-md:justify-between"><span className="block text-sm text-muted">Libro</span><span className="max-md:text-right"><span className="serif-num text-2xl">{clp(p)}</span>{o.listPrice && o.listPrice > p && <span className="block text-sm"><s className="nums text-muted">{clp(o.listPrice)}</s> <span className="text-good">{Math.round((1 - p / o.listPrice) * 100)} % menos</span></span>}</span></p>
          <p className="nums max-md:flex max-md:justify-between"><span className="block text-sm text-muted">Despacho</span>{o.shipping === null ? 'Por consultar' : o.shipping === 0 ? 'Gratis' : clp(o.shipping)}</p>
          <p className="nums max-md:flex max-md:justify-between"><span className="block text-sm text-muted">Total</span>{t === null ? 'Por consultar' : <strong>{clp(t)}</strong>}</p>
          <div className="md:text-right"><p className={cn('text-sm', o.inStock === null ? 'text-muted' : o.inStock ? 'text-good' : 'text-wine')}>{o.inStock === null ? 'Stock por confirmar' : o.inStock ? 'Con stock' : 'Agotado'}</p><p className="nums mb-1 text-sm text-muted">{day(o.checkedAt)}, {o.checkedAt.slice(11, 16)}{o.checkedAt.slice(0, 10) < old && <span className="block text-wine">Precio desactualizado</span>}</p>
            {(o.url ?? store.url) && <a className="link inline-flex items-center gap-1.5" href={(o.url ?? store.url)!} target="_blank" rel="noreferrer">Ir a la tienda<ExternalLink className="size-3.5" /></a>}
            <div className="mt-1 -ml-3 flex md:-mr-3 md:justify-end"><Button size="sm" variant="ghost" onClick={() => show({ kind: 'offer', workId: e.workId, offer: o })}>Editar<span className="sr-only"> precio en {store.name}</span></Button>
              <Button size="sm" variant="ghost" onClick={() => show({ kind: 'confirm', title: 'Quitar precio', text: `Se borrará el precio de ${store.name} con su historial.${store.mode === 'automatic' ? ' Volverá a aparecer si la librería tiene el libro.' : ''}`, action: 'Quitar', run: () => void run('removeOffer', [o.id], 'Precio quitado') })}>Quitar<span className="sr-only"> precio en {store.name}</span></Button></div></div>
        </li>);
    })}</ul>
  );
}
