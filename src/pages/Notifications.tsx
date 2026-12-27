import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BookLink, Drop, Empty, PageHead, Section } from '@/components/bits';
import { Cover } from '@/components/Cover';
import { useDialogs } from '@/components/Dialogs';
import { Button, Field, Switch } from '@/components/ui';
import * as act from '@/data/actions';
import { useLibrary, useRun } from '@/data/store';
import type { AlertRule } from '@/data/types';
import { clp, day, plural } from '@/lib/format';

const text = (a: AlertRule) => a.kind === 'any' ? 'Cualquier bajada' : a.kind === 'percent' ? `Baja de ${a.value} % o más desde ${clp(a.reference ?? 0)}` : `Llega a ${clp(a.value ?? 0)} o menos`;

export default function Notifications() {
  const lib = useLibrary(), run = useRun(), { show } = useDialogs(), [pick, setPick] = useState(''), pending = lib.notices.filter(n => !n.read).length;
  const chosen = lib.wishlist.some(w => w.workId === pick) ? pick : lib.wishlist[0]?.workId;
  return (
    <>
      <PageHead title="Alertas" intro={pending ? `Tienes ${plural(pending, 'aviso pendiente', 'avisos pendientes')}` : 'Estás al día'}>{pending > 0 && <Button onClick={() => run('readNotice', [])}>Marcar todas como leídas</Button>}</PageHead>
      <div className="grid gap-14 lg:grid-cols-[1.4fr_1fr]">
        <Section title="Avisos">{lib.notices.length ? <ul className="divide-y border-y">{lib.notices.map(n => { const w = act.workById(lib, n.workId), o = lib.offers.find(x => x.id === n.offerId)!;
          return <li key={n.id} className={`flex gap-4 py-4 ${n.read ? '' : 'shadow-[inset_3px_0_0_var(--gold)] pl-4'}`}><Cover work={w} edition={act.editionById(lib, o.editionId)} className="w-14 shrink-0 self-start" />
            <div className="flex-1"><h3><BookLink id={w.id} tab="precios">{w.title}</BookLink></h3><p>{n.before === null ? 'Disponible a' : <>De <s className="nums text-muted">{clp(n.before)}</s> a</>} <strong className="nums">{clp(n.after)}</strong> <Drop before={n.before} after={n.after} /></p>
              <p className="text-sm text-muted">{lib.stores.find(s => s.id === o.storeId)!.name}, {day(n.date)}</p><div className="mt-2 flex flex-wrap items-center gap-4 text-sm"><BookLink id={w.id} tab="precios" className="link">Ver oferta</BookLink>{!n.read && <button type="button" className="link py-1" onClick={() => run('readNotice', [n.id])}>Marcar como leída</button>}</div></div></li>; })}</ul>
          : <Empty title="Sin avisos">Te avisaremos aquí cuando baje un precio.</Empty>}</Section>
        <Section title="Reglas"><ul className="divide-y border-y">{lib.alerts.map(a => { const w = act.workById(lib, a.workId);
          return <li key={a.id} className="flex items-center gap-3 py-3.5"><div className="flex-1"><h3><BookLink id={w.id}>{w.title}</BookLink></h3><p className="text-sm text-muted">{text(a)}, {a.condition === 'Nuevo' ? 'nuevos' : 'usados'}</p></div>
            <Switch checked={a.enabled} onCheckedChange={() => run('toggleAlert', [a.id])} aria-label={`Alerta de ${w.title}: ${text(a)}`} />
            <Button size="sm" variant="ghost" className="px-2" aria-label={`Eliminar alerta de ${w.title}: ${text(a)}`} onClick={() => show({ kind: 'confirm', title: 'Eliminar alerta', text: `Dejarás de recibir esta alerta de ${w.title}.`, action: 'Eliminar alerta', run: () => void run('removeAlert', [a.id], 'Alerta eliminada') })}><Trash2 /></Button></li>; })}
          {!lib.alerts.length && <li className="py-5 text-muted">No tienes reglas activas.</li>}</ul>
          {chosen && <div className="mt-5 flex items-end gap-2"><div className="min-w-0 flex-1"><Field label="Nueva alerta para"><select className="field" value={chosen} onChange={e => setPick(e.target.value)}>{lib.wishlist.map(w => <option key={w.workId} value={w.workId}>{act.workById(lib, w.workId).title}</option>)}</select></Field></div><Button onClick={() => show({ kind: 'alert', workId: chosen })}>Crear</Button></div>}
        </Section>
      </div>
    </>
  );
}
