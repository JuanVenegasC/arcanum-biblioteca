import { Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookLink, Empty, PageHead, Segmented } from '@/components/bits';
import { Cover } from '@/components/Cover';
import { useDialogs } from '@/components/Dialogs';
import { Elsewhere } from '@/components/Elsewhere';
import { Offers } from '@/components/Offers';
import { Button } from '@/components/ui';
import * as act from '@/data/actions';
import { useRefresh } from '@/data/prices';
import { simulate, useLibrary } from '@/data/store';
import type { Condition } from '@/data/types';
import { bestOffer, priceOf } from '@/lib/calc';
import { DEMO } from '@/lib/env';
import { clp } from '@/lib/format';
import { toast } from '@/lib/toast';

export default function Prices() {
  const lib = useLibrary(), { show } = useDialogs(), { refresh, busy } = useRefresh(), [params, setParams] = useSearchParams(), [condition, setCondition] = useState<Condition>('Nuevo');
  const works = lib.wishlist.map(w => act.workById(lib, w.workId)), current = works.find(w => w.id === params.get('libro')) ?? works[0];
  return (
    <>
      <PageHead title="Comparador de precios" intro="Las ofertas de tu wishlist, con el despacho a la vista">{DEMO ? <Button onClick={() => { simulate(); toast('Actualización simulada. Revisa tus avisos.'); }}><RefreshCw />Simular actualización</Button>
        : works.length > 0 && <Button disabled={busy} onClick={() => void refresh()}><RefreshCw className={busy ? 'animate-spin' : ''} />{busy ? 'Consultando librerías…' : 'Actualizar precios'}</Button>}</PageHead>
      {!current ? <Empty title="Nada que comparar">Agrega libros a tu wishlist para ver sus ofertas.</Empty> : <div className="grid items-start gap-8 lg:grid-cols-[17rem_1fr] lg:gap-12">
        <ul aria-label="Libros de la wishlist" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:px-0">{works.map(w => { const o = bestOffer(act.offersOf(lib, w.id), condition);
          return <li key={w.id} className="shrink-0"><button type="button" aria-pressed={w === current} onClick={() => setParams({ libro: w.id }, { replace: true })} className="flex w-60 items-center gap-3 rounded-[3px] border border-transparent p-2.5 text-left hover:bg-raised/50 aria-pressed:border-gold aria-pressed:bg-surface lg:w-full">
            <Cover work={w} edition={act.editionsOf(lib, w.id)[0]} className="w-11 shrink-0" /><span><span className="block font-serif text-lg leading-tight font-semibold">{w.title}</span><span className="nums text-sm text-muted">{o ? `Desde ${clp(priceOf(o))}` : 'Sin ofertas'}</span></span></button></li>; })}</ul>
        <section className="min-w-0"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-3xl"><BookLink id={current.id} tab="historial">{current.title}</BookLink></h2>
          <Segmented label="Condición" value={condition} onChange={setCondition} options={[{ value: 'Nuevo', label: 'Nuevos' }, { value: 'Usado', label: 'Usados' }]} /></div><Offers offers={act.offersOf(lib, current.id)} condition={condition} />
          <Button className="mt-5" onClick={() => show({ kind: 'offer', workId: current.id })}><Plus />Agregar precio</Button>
          <Elsewhere key={current.id} workId={current.id} />
          {DEMO && <p className="mt-4 text-sm text-muted">Los precios son inventados. En esta demostración, los enlaces abren la portada de cada tienda y no el producto.</p>}</section>
      </div>}
    </>
  );
}
