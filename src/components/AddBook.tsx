import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as act from '@/data/actions';
import { elsewhereQuery, storePrice } from '@/data/prices';
import { LIBRARY_KEY, useLibrary, useRun } from '@/data/store';
import type { Edition, Library, Work } from '@/data/types';
import { DEMO } from '@/lib/env';
import { complete, findIsbn, groupBooks, guessPlace, isLink, moreEditions, readLink, sameBook, searchCatalog, SOURCES, type Found, type FoundBook } from '@/lib/catalog';
import { values } from '@/lib/form';
import { clp, listed, plain, plural } from '@/lib/format';
import { EditionFields, isbnProblem, readEdition, readWork, withCover, WorkFields, type CoverChoice } from './BookForms';
import { Cover } from './Cover';
import { Button, Modal } from './ui';

type Step = { at: 'search' } | { at: 'editions'; book: FoundBook } | { at: 'form'; found?: Found; book?: FoundBook };
const HOUR = 3_600_000;
const FoundCover = ({ e, className }: { e: Found; className: string }) => <Cover work={{ id: e.title, title: e.title, author: e.author }} edition={{ coverUrl: e.coverUrl } as Edition} className={className} />;
const facts = (e: Found) => [e.format !== 'Sin dato' && e.format, e.pages > 0 && `${e.pages} páginas`, e.isbn && `ISBN ${e.isbn}`].filter(Boolean).join(', ');

function useSettled(value: string, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = setTimeout(() => setSettled(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return settled;
}

export function AddBook({ close, onOwned, onVolumes }: { close: () => void; onVolumes: () => void; onOwned: (workId: string, editionId?: string) => void }) {
  const lib = useLibrary(), [q, setQ] = useState(''), [step, setStep] = useState<Step>({ at: 'search' });
  const back = () => setStep(step.at === 'form' && step.book ? { at: 'editions', book: step.book } : { at: 'search' });
  const title = step.at === 'search' ? 'Agregar un libro' : step.at === 'editions' ? step.book.title : step.found ? 'Revisa la ficha' : 'Registrar a mano';
  const text = step.at === 'search' ? 'Busca ediciones en español por título, autor o ISBN, o pega el enlace del libro en una librería.'
    : step.at === 'editions' ? 'Elige la edición que te interesa. Después podrás agregar otras.' : step.found ? `Datos de ${lib.stores.find(s => s.slug === step.found!.shop?.slug)?.name ?? step.found.source}. Corrige lo que haga falta.` : 'Para libros que no aparecen en los catálogos.';
  return (
    <Modal open onOpenChange={close} wide title={title} description={text}>
      {step.at !== 'search' && <Button size="sm" variant="ghost" className="mb-4 -ml-3" onClick={back}><ArrowLeft />{step.at === 'form' && step.book ? 'Volver a las ediciones' : 'Volver a buscar'}</Button>}
      {step.at === 'search' && <Results q={q} setQ={setQ} close={close} pick={book => setStep({ at: 'editions', book })} manual={() => setStep({ at: 'form' })} volumes={onVolumes} fromLink={found => { setQ(''); setStep({ at: 'form', found }); }} />}
      {step.at === 'editions' && <Editions book={step.book} pick={found => setStep({ at: 'form', found, book: step.book })} />}
      {step.at === 'form' && <Form found={step.found} close={close} onOwned={onOwned} />}
    </Modal>
  );
}

function Results({ q, setQ, close, pick, manual, volumes, fromLink }: { volumes: () => void; fromLink: (e: Found) => void; q: string; setQ: (q: string) => void; close: () => void; pick: (b: FoundBook) => void; manual: () => void }) {
  const lib = useLibrary(), run = useRun(), settled = useSettled(q.trim(), 500);
  const words = plain(q).trim(), isbn = findIsbn(q), link = isLink(q), ready = settled.length >= 3;
  const mine = lib.works.filter(w => words && (isbn ? act.editionsOf(lib, w.id).some(e => e.isbn === isbn) : plain(`${w.title} ${w.author}`).includes(words))).slice(0, 5);
  const search = useInfiniteQuery({
    queryKey: ['catalog', settled], enabled: ready && !isLink(settled), staleTime: HOUR, gcTime: HOUR, initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => searchCatalog(settled, pageParam, signal), getNextPageParam: (last, _, page) => last.more && page < 5 ? page + 1 : undefined,
  });
  const page = useQuery({ queryKey: ['link', settled], enabled: ready && isLink(settled), staleTime: HOUR, retry: false, queryFn: ({ signal }) => readLink(settled, signal) });
  const known = page.data?.found?.isbn && lib.editions.find(e => e.isbn === page.data!.found!.isbn), found = link && settled === q.trim() && !known ? page.data?.found : null;
  useEffect(() => { if (found) fromLink(found); }, [found]); // eslint-disable-line react-hooks/exhaustive-deps
  const typing = q.trim() !== settled, books = link ? page.data?.books ?? [] : groupBooks(search.data?.pages.flatMap(p => p.books) ?? []), failed = [...new Set(search.data?.pages.flatMap(p => p.failed) ?? [])];
  const waiting = q.trim().length >= 3 && (typing || search.isLoading || page.isLoading), show = ready && !typing && (link ? page.data : search.data);
  return <>
    <label className="relative block"><Search className="absolute top-3 left-3 size-5 text-muted" /><span className="sr-only">Título, autor, ISBN o enlace</span>
      <input className="field pl-11" autoFocus placeholder="Título, autor, ISBN o enlace" value={q} onChange={e => setQ(e.target.value)} /></label>
    {mine.length > 0 && <section className="mt-6"><h2 className="text-xl">Ya registrados</h2><ul className="divide-y">{mine.map(w => {
      const eds = act.editionsOf(lib, w.id), wished = lib.wishlist.some(x => x.workId === w.id), owned = act.copiesOf(lib, w.id).length > 0;
      return <li key={w.id} className="flex items-center gap-4 py-3 max-sm:flex-wrap"><Cover work={w} edition={eds[0]} className="w-12 shrink-0" />
        <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-5rem)]"><Link to={`/books/${w.id}`} onClick={close} className="font-serif text-xl font-semibold hover:text-gold">{w.title}</Link><p className="text-sm text-muted">{w.author}, {plural(eds.length, 'edición', 'ediciones')}{owned && '. Ya lo tienes'}</p></div>
        {wished ? <span className="text-sm text-muted">En tu wishlist</span> : <Button size="sm" className="max-sm:w-full" onClick={() => run('addWish', [w.id], `${w.title} está en tu wishlist`)}>Agregar<span className="sr-only"> {w.title} a la wishlist</span></Button>}</li>;
    })}</ul></section>}
    <div aria-live="polite">
      {show && !waiting && link && known && <p className="mt-6 text-muted">Esa edición ya está registrada: <Link className="link" to={`/books/${known.workId}`} onClick={close}>{act.workById(lib, known.workId).title}</Link>.</p>}
      {show && !waiting && link && (page.data?.problem || (!page.data?.found && !books.length)) && <p className="mt-6 text-muted">{page.data?.problem} {books.length ? 'Encontré el libro por su ISBN:' : 'Busca el libro por título o ISBN.'}</p>}
      {link && page.isError && <p className="mt-6 text-muted">No se pudo leer ese enlace. Busca el libro por título o ISBN.</p>}
      {waiting && <p className="mt-6 text-muted">{link ? 'Leyendo la ficha de la librería…' : `Buscando en ${listed(SOURCES)}…`}</p>}
      {show && !waiting && failed.length > 0 && <p className="mt-6 text-muted">No hubo respuesta de {failed.join(' ni de ')}. <button type="button" className="link" onClick={() => search.refetch()}>Reintentar</button></p>}
      {show && !waiting && !link && !books.length && failed.length < SOURCES.length && <p className="mt-6 text-muted">No hay ediciones en español para esa búsqueda. Puedes registrar el libro a mano.</p>}
    </div>
    {show && books.length > 0 && <section className="mt-6"><h2 className="text-xl">En los catálogos</h2><ul className="divide-y">{books.map(b => {
      const e = b.editions.find(x => x.coverUrl) ?? b.editions[0], work = lib.works.find(w => sameBook(w, b));
      return <li key={`${b.title}|${b.author}|${e.isbn ?? e.olid}`} className="flex items-center gap-4 py-3 max-sm:flex-wrap"><FoundCover e={e} className="w-12 shrink-0" />
        <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-5rem)]"><h3 className="text-xl">{b.title}</h3><p className="text-sm text-muted">{b.author || 'Autor sin dato'}{work && '. Ya lo registraste'}</p>
          <p className="text-sm text-muted">{b.editions.length === 1 ? [e.publisher, e.year].filter(Boolean).join(', ') : plural(b.editions.length, 'edición', 'ediciones')}</p></div>
        <Button size="sm" className="max-sm:w-full" onClick={() => pick(b)}>Ver ediciones<span className="sr-only"> de {b.title}</span></Button></li>;
    })}</ul>
      {search.hasNextPage && <Button className="mt-4 w-full" disabled={search.isFetchingNextPage} onClick={() => search.fetchNextPage()}>{search.isFetchingNextPage ? 'Buscando…' : 'Más resultados'}</Button>}</section>}
    <div className="mt-6 grid gap-2 sm:grid-cols-2"><Button onClick={manual}>Registrar un libro a mano</Button><Button onClick={volumes}>Agregar varios tomos</Button></div>
  </>;
}

function Editions({ book, pick }: { book: FoundBook; pick: (e: Found) => void }) {
  const lib = useLibrary(), [busy, setBusy] = useState(''), [all, setAll] = useState(false);
  const more = useQuery({ queryKey: ['editions', book.title, book.author, book.works.map(w => w.key)], queryFn: ({ signal }) => moreEditions(book, signal), staleTime: HOUR, gcTime: HOUR });
  const editions = more.data?.editions ?? book.editions, shown = all ? editions : editions.slice(0, 12);
  return <>
    <ul className="divide-y border-y">{shown.map((e, i) => {
      const id = e.isbn ?? e.olid ?? String(i), saved = e.isbn && lib.editions.some(x => x.isbn === e.isbn);
      return <li key={id} className="flex items-center gap-4 py-3 max-sm:flex-wrap"><FoundCover e={e} className="w-14 shrink-0" />
        <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-5rem)]"><h3 className="text-lg">{e.publisher || 'Editorial sin dato'}{e.year && `, ${e.year}`}</h3><p className="nums text-sm text-muted">{facts(e)}</p><p className="text-sm text-muted">{e.source}</p></div>
        {saved ? <span className="text-sm text-muted">Ya registrada</span>
          : <Button size="sm" className="max-sm:w-full" disabled={Boolean(busy)} onClick={async () => { setBusy(id); const full = await complete(e); pick({ ...full, title: book.title, author: book.author || full.author, genre: full.genre || editions.find(x => x.genre)?.genre || '', synopsis: full.synopsis || editions.find(x => x.synopsis)?.synopsis || '' }); }}>{busy === id ? 'Abriendo…' : 'Elegir'}<span className="sr-only"> la edición de {e.publisher || 'editorial sin dato'}{e.year && `, ${e.year}`}</span></Button>}</li>;
    })}</ul>
    {editions.length > shown.length && <Button className="mt-4 w-full" onClick={() => setAll(true)}>Ver las {editions.length} ediciones</Button>}
    <p aria-live="polite" className="mt-4 text-sm text-muted">{more.isLoading ? 'Buscando más ediciones en español…' : more.isError || more.data?.failed ? 'No se pudieron consultar todas las ediciones.' : ''}</p>
  </>;
}

function Form({ found, close, onOwned }: { found?: Found; close: () => void; onOwned: (workId: string, editionId?: string) => void }) {
  const lib = useLibrary(), run = useRun(), client = useQueryClient();
  const [cover, setCover] = useState<CoverChoice>({ url: found?.coverUrl ?? null, file: null }), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [target] = useState(() => found && lib.works.find(w => sameBook(w, found)));
  const store = lib.stores.find(s => s.slug === found?.shop?.slug), offers = found?.shop?.offers ?? [];
  /** Guarda el precio leído y cierra, o sigue con el registro del ejemplar que ya se tiene. */
  const done = async (own: boolean) => {
    const old = new Set(lib.editions.map(e => e.id)), added = client.getQueryData<Library>(LIBRARY_KEY)!.editions.find(e => !old.has(e.id));
    if (!own && added && offers.length) await storePrice(e => e.id === added.id, found!.shop!);
    // Sin esperar: busca el libro en las demás tiendas y avisa si lo encuentra.
    if (!own && added && !DEMO) void client.prefetchQuery(elsewhereQuery(added.workId));
    if (own && added) onOwned(added.workId, added.id); else close();
  };
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={async e => {
      const own = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'own', f = values(e), edition = { ...readEdition(f), source: found?.shop?.slug ?? found?.source ?? 'manual' };
      const problem = isbnProblem(lib, edition.isbn);
      setError(problem);
      if (problem) return;
      if (target) {
        setBusy(true);
        if (await withCover(cover, null, coverUrl => run('saveEdition', [{ ...edition, id: '', workId: target.id, coverUrl }], `Nueva edición de ${target.title}`))) await done(own); else setBusy(false);
        return;
      }
      const work: Work = { id: crypto.randomUUID(), ...readWork(f) };
      if (lib.works.some(w => sameBook(w, work))) return setError('Ese libro ya está registrado. Agrega esta edición desde su ficha.');
      setBusy(true);
      const saved = await withCover(cover, null, coverUrl => run('addWork', [work, { ...edition, id: work.id + '-e', workId: work.id, coverUrl }, !own], own ? undefined : `${work.title} está en tu wishlist`));
      if (saved) await done(own); else setBusy(false);
    }}>
      {target ? <p className="sm:col-span-2">Se agregará como otra edición de <strong>{target.title}</strong>, que ya registraste.</p> : <WorkFields work={found && { ...found, ...guessPlace(found, lib.series) }} />}
      <EditionFields edition={found} title={found?.title ?? 'Sin portada'} cover={cover} setCover={setCover} />
      {store && offers.length > 0 && <p className="sm:col-span-2">En {store.name}: {offers.map(o => `${o.condition === 'new' ? 'nuevo' : 'usado'} a ${clp(o.price)}`).join(', ')}. El precio quedará guardado si lo agregas a tu wishlist.</p>}
      {error && <p role="alert" className="text-wine sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" variant="primary" disabled={busy}>{target ? 'Agregar edición' : 'Agregar a la wishlist'}</Button>
        <Button type="submit" value="own" disabled={busy}>Ya lo tengo</Button>
      </div>
    </form>
  );
}
