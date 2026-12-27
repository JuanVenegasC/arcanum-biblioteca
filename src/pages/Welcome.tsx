import { useState } from 'react';
import { Emblem, Flourish } from '@/art/Emblem';
import { readSettings, SettingsFields } from '@/components/SettingsFields';
import { Section, Segmented } from '@/components/bits';
import { Button } from '@/components/ui';
import { useLibrary, useRun } from '@/data/store';
import { setTheme, useTheme } from '@/lib/session';

/** Configuración inicial. Layout la muestra hasta que se guarda por primera vez. */
export function Welcome() {
  const { settings } = useLibrary(), run = useRun(), theme = useTheme(), [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <header className="mb-10 text-center"><Emblem className="mx-auto w-20 text-gold" /><h1 className="mt-4">Prepara tu biblioteca</h1><p className="mt-2 text-muted">Podrás cambiar todo esto después, en Configuración.</p><Flourish className="mx-auto mt-6 w-56 text-gold" /></header>
      <form onSubmit={async e => { e.preventDefault(); setBusy(true); await run('saveSettings', [{ ...readSettings(e.currentTarget), theme }]); setBusy(false); }}>
        <SettingsFields s={settings} />
        <Section title="Apariencia" className="mb-10"><Segmented label="Tema" value={theme} onChange={setTheme} options={[{ value: 'dark', label: 'Biblioteca nocturna' }, { value: 'light', label: 'Biblioteca de día' }]} /></Section>
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? 'Guardando…' : 'Entrar a mi biblioteca'}</Button>
      </form>
    </main>
  );
}
