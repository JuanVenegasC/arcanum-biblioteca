import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useState } from 'react';
import { importPlan } from '@/data/api';
import { explain, LIBRARY_KEY, queryClient, useLibrary } from '@/data/store';
import { DEMO, TODAY } from '@/lib/env';
import { plural } from '@/lib/format';
import { toast } from '@/lib/toast';
import { decode, parseCsv, review, template, toCsv, toTables, type Review, type Tables } from '@/lib/transfer';
import { Section } from './bits';
import { Button, Modal } from './ui';

function save(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
/** Las bibliotecas de Excel se cargan solo al usarlas. */
async function excel(tables: Tables, name: string) {
  const { writeExcel } = await import('@/lib/excel');
  save(await writeExcel(tables), name);
}
async function open(file: File): Promise<Tables> {
  if (file.size > 10_000_000) throw new Error('El archivo pesa más de 10 MB.');
  if (/\.xlsx$/i.test(file.name)) {
    const { readExcel } = await import('@/lib/excel');
    return readExcel(await file.arrayBuffer()).catch(error => { console.error(error); throw new Error('No se pudo abrir ese Excel. Guárdalo de nuevo como .xlsx e intenta otra vez.'); });
  }
  if (/\.(csv|txt|tsv)$/i.test(file.name)) return { Libros: parseCsv(decode(await file.arrayBuffer())) };
  throw new Error('Elige un archivo .xlsx o .csv.');
}

export function DataTransfer() {
  const lib = useLibrary(), [importing, setImporting] = useState(false), [busy, setBusy] = useState(false);
  const download = async (task: () => Promise<void> | void) => {
    setBusy(true);
    try { await task(); } catch (error) { console.error(error); toast('No se pudo crear el archivo. Intenta otra vez.'); }
    setBusy(false);
  };
  return (
    <Section title="Respaldo e importación" className="mt-14">
      <div className="divide-y border-y">
        <div className="py-5"><h3 className="text-lg">Descargar</h3>
          <p className="mt-1 mb-4 text-muted">El respaldo en Excel guarda libros, ejemplares, lecturas, precios, alertas y colecciones, y se puede volver a importar. El CSV lleva solo la lista de libros.</p>
          <div className="flex flex-wrap gap-2"><Button variant="primary" disabled={busy} onClick={() => void download(() => excel(toTables(lib), `arcanum-respaldo-${TODAY}.xlsx`))}><Download />Respaldo en Excel</Button>
            <Button disabled={busy} onClick={() => void download(() => save(new Blob([toCsv(toTables(lib).Libros)], { type: 'text/csv;charset=utf-8' }), `arcanum-libros-${TODAY}.csv`))}><Download />Lista en CSV</Button></div></div>
        {!DEMO && <div className="py-5"><h3 className="text-lg">Importar</h3>
          <p className="mt-1 mb-4 text-muted">Carga un respaldo, tu propia lista en Excel o CSV, o la exportación de Goodreads. Verás qué se agregará antes de confirmar, y lo que ya tienes no cambia.</p>
          <div className="flex flex-wrap gap-2"><Button onClick={() => setImporting(true)}><Upload />Importar archivo</Button>
            <Button variant="ghost" disabled={busy} onClick={() => void download(() => excel(template(), 'arcanum-planilla.xlsx'))}><FileSpreadsheet />Descargar planilla vacía</Button></div></div>}
      </div>
      {importing && <ImportDialog close={() => setImporting(false)} />}
    </Section>
  );
}

function ImportDialog({ close }: { close: () => void }) {
  const lib = useLibrary(), [name, setName] = useState(''), [found, setFound] = useState<Review | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setError(null); setFound(null); setName(file.name);
    try { setFound(review(await open(file), lib, TODAY)); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo leer el archivo.'); }
    setBusy(false);
  };
  const confirm = async () => {
    setBusy(true); setError(null);
    try {
      await importPlan(found!.plan);
      await queryClient.invalidateQueries({ queryKey: LIBRARY_KEY });
      toast('Importación terminada'); close();
    } catch (e) { setError(`No se importó nada. ${explain(e)}`); setBusy(false); }
  };
  const c = found?.counts, lines = c ? [[c.books, 'libro nuevo', 'libros nuevos'], [c.editions, 'edición nueva de un libro que ya tienes', 'ediciones nuevas de libros que ya tienes'], [c.copies, 'ejemplar en tu biblioteca', 'ejemplares en tu biblioteca'], [c.wishes, 'libro en tu wishlist', 'libros en tu wishlist'],
    [c.readings, 'lectura', 'lecturas'], [c.offers, 'precio guardado', 'precios guardados'], [c.collections, 'libro puesto en una colección', 'libros puestos en colecciones']] as [number, string, string][] : [];
  return (
    <Modal open onOpenChange={v => { if (!v && !(busy && found)) close(); }} wide title="Importar archivo" description="Excel (.xlsx) o CSV">
      <label className="block"><span className="mb-1 block text-sm text-muted">Archivo</span>
        <input type="file" accept=".xlsx,.csv,.tsv,.txt" disabled={busy} onChange={e => void pick(e.target.files?.[0])} className="field cursor-pointer file:mr-3 file:border-0 file:bg-transparent file:font-medium file:text-ink" /></label>
      <div aria-live="polite" className="mt-5">
        {busy && <p className="text-muted">{found ? 'Importando…' : 'Leyendo el archivo…'}</p>}
        {error && <p role="alert" className="text-wine">{error}</p>}
        {found && (found.total ? <><h3 className="text-lg">Se agregará desde {name}</h3>
          <ul className="mt-2 divide-y border-y">{lines.filter(([n]) => n > 0).map(([n, one, many]) => <li key={one} className="nums py-2">{plural(n, one, many)}</li>)}</ul>
          {found.undated > 0 && <p className="mt-3 text-muted">{plural(found.undated, 'ejemplar no trae fecha y quedará con la de hoy', 'ejemplares no traen fecha y quedarán con la de hoy')}.</p>}</>
          : <p>No hay nada que agregar: lo que se pudo leer de {name} ya está en Arcanum.</p>)}
        {found && found.issues.length > 0 && <div className="mt-6"><h3 className="text-lg">{plural(found.issues.length, 'aviso', 'avisos')}</h3>
          <ul className="mt-2 grid max-h-56 gap-1.5 overflow-y-auto border-y py-3 text-sm" tabIndex={0}>{found.issues.slice(0, 200).map((x, i) => <li key={i}><span className="nums text-muted">{x.sheet}, fila {x.row}:</span> {x.text}</li>)}</ul></div>}
      </div>
      {found && found.total > 0 && <Button variant="primary" className="mt-6 w-full" disabled={busy} onClick={() => void confirm()}>{busy ? 'Importando…' : 'Importar'}</Button>}
    </Modal>
  );
}
