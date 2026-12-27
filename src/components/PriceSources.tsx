import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dailyActive, setDaily } from '@/data/prices';
import { useLibrary } from '@/data/store';
import type { Store } from '@/data/types';
import { day, plural } from '@/lib/format';
import { toast } from '@/lib/toast';
import { Section } from './bits';
import { Switch } from './ui';

const HOW: Record<Store['mode'], string> = { automatic: 'Automática, por ISBN', semi_automatic: 'Automática, desde el enlace que agregues', manual: 'Precios anotados a mano' };

export function PriceSources() {
  const lib = useLibrary(), client = useQueryClient(), daily = useQuery({ queryKey: ['daily'], queryFn: dailyActive }), used = lib.stores.filter(s => s.mode === 'automatic' || (s.mode !== 'manual' && lib.syncs.some(x => x.storeId === s.id)));
  const rest = (['semi_automatic', 'manual'] as const).map(mode => [mode, lib.stores.filter(s => s.mode === mode && !used.includes(s)).map(s => s.name)] as const).filter(([, names]) => names.length);
  const change = async (active: boolean) => {
    try { await setDaily(active); toast(active ? 'Los precios se revisarán cada mañana' : 'Revisión diaria desactivada'); }
    catch (error) { console.error(error); toast('No se pudo cambiar. Revisa que la migración de precios esté aplicada en Supabase.'); }
    await client.invalidateQueries({ queryKey: ['daily'] });
  };
  return (
    <Section title="Precios" className="mt-14">
      <div className="flex min-h-13 items-center justify-between gap-4 border-y py-2"><label htmlFor="daily">Revisar los precios de mi wishlist cada mañana</label><Switch id="daily" checked={daily.data ?? false} disabled={daily.isPending} onCheckedChange={v => void change(v)} /></div>
      <ul className="divide-y border-b">{used.map(s => { const last = lib.syncs.find(x => x.storeId === s.id);
        return <li key={s.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3"><div><h3 className="text-lg">{s.name}</h3><p className="text-sm text-muted">{HOW[s.mode]}</p></div>
          <p className="text-sm text-muted sm:max-w-[22rem] sm:text-right">{last ? <>{day(last.at)}, {last.at.slice(11, 16)}<span className="block">{last.error ? <span className="text-wine">{last.error}</span> : plural(last.updated, 'precio leído', 'precios leídos')}</span></> : 'Aún no se consulta'}</p></li>; })}</ul>
      {rest.map(([mode, names]) => <p key={mode} className="mt-4 max-w-[65ch] text-sm text-muted">{HOW[mode]}: {names.join(', ')}.</p>)}
    </Section>
  );
}
