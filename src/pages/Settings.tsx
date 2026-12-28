import { Moon, Sun } from 'lucide-react';
import { PageHead, Section, Segmented } from '@/components/bits';
import { DataTransfer } from '@/components/DataTransfer';
import { PriceSources } from '@/components/PriceSources';
import { readSettings, SettingsFields } from '@/components/SettingsFields';
import { Button, Switch } from '@/components/ui';
import { useLibrary, useRun } from '@/data/store';
import { DEMO } from '@/lib/env';
import { calm, setEntrance, setTheme, useEntrance, useTheme } from '@/lib/session';

export default function Settings() {
  const { settings: s } = useLibrary(), run = useRun(), theme = useTheme(), entrance = useEntrance();
  return (
    <div className="max-w-2xl"><PageHead title="Configuración" />
      <form onSubmit={e => { e.preventDefault(); void run('saveSettings', [readSettings(e.currentTarget)], 'Configuración guardada'); }}>
        <SettingsFields s={s} />
        <Button type="submit" variant="primary">Guardar cambios</Button>
      </form>
      <Section title="Apariencia" className="mt-14"><Segmented label="Tema" value={theme} onChange={v => { setTheme(v); void run('saveSettings', [{ theme: v }]); }} options={[{ value: 'dark', label: 'Biblioteca nocturna', icon: <Moon /> }, { value: 'light', label: 'Biblioteca de día', icon: <Sun /> }]} />
        {calm() && <div className="mt-5 flex min-h-13 items-center justify-between gap-4 border-y py-2"><div><label htmlFor="entrance">Ver la animación de entrada</label><p className="text-sm text-muted">Este dispositivo pide reducir las animaciones, así que Arcanum la salta. Se guarda solo en este navegador.</p></div><Switch id="entrance" checked={entrance} onCheckedChange={setEntrance} /></div>}</Section>
      {!DEMO && <PriceSources />}
      <DataTransfer />
      <Section title="Región" className="mt-14"><dl className="divide-y border-y">{[['Idioma', 'Español de Chile'], ['Moneda', 'Peso chileno, $15.990'], ['Fecha', 'DD/MM/AAAA'], ['Zona horaria', 'America/Santiago']].map(([k, v]) => <div key={k} className="flex justify-between py-2.5"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl></Section>
    </div>
  );
}
