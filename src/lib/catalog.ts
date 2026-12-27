/** Búsqueda de fichas en catálogos públicos. Solo ediciones en español. */
import type { Edition, Format, Place, Series, WorkKind } from '../data/types.ts';
import { validIsbn13 } from './calc.ts';
import { plain } from './format.ts';
import { supabase } from './supabase.ts';

/** Edición encontrada, con los datos de su obra. */
export interface Found extends Omit<Edition, 'id' | 'workId' | 'source'> {
  title: string; author: string; genre: string; synopsis: string; source: string;
  /** Identificador en Open Library, para pedir páginas y formato al elegirla. */
  olid?: string;
  /** Precio leído en la misma página, si salió del enlace de una tienda. */
  shop?: { slug: string; url: string; offers: { condition: 'new' | 'used'; price: number; list: number | null; stock: boolean | null }[] };
}
export interface FoundBook { title: string; author: string; editions: Found[]; works: { key: string; count: number }[] }

const GOOGLE_KEY = import.meta.env?.VITE_GOOGLE_BOOKS_KEY as string | undefined;
const OL = 'https://openlibrary.org';
// Respuestas externas: se leen con cuidado, campo por campo.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;

/* ---------- Limpieza de datos ---------- */
export function toIsbn13(text: string): string | null {
  const s = text.replace(/[\s-]/g, '').toUpperCase();
  if (validIsbn13(s)) return s;
  if (!/^\d{9}[\dX]$/.test(s) || [...s].reduce((n, c, i) => n + (10 - i) * (c === 'X' ? 10 : Number(c)), 0) % 11) return null;
  const base = '978' + s.slice(0, 9);
  return base + (10 - [...base].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10) % 10;
}
export const isLink = (text: string) => /^https?:\/\//i.test(text.trim());
/** ISBN escrito tal cual o dentro del enlace de una tienda. */
export const findIsbn = (text: string) => isLink(text) ? text.match(/97[89]\d{10}/g)?.find(validIsbn13) ?? null : toIsbn13(text);

export const toFormat = (s = ''): Format => {
  const t = plain(s);
  return /bolsillo|pocket|mass market/.test(t) ? 'Bolsillo' : /dura|hard|cartone/.test(t) ? 'Tapa dura' : /rustic|blanda|paper|soft/.test(t) ? 'Tapa blanda' : 'Sin dato';
};
const toYear = (s: unknown) => Number(String(s ?? '').match(/\b(1[4-9]|20)\d\d\b/)?.[0]) || null;
const toPages = (n: unknown) => Math.max(0, Math.round(Number(n))) || 0;
const NAMED: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>', nbsp: ' ', laquo: '«', raquo: '»', iexcl: '¡', iquest: '¿', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
const MARK: Record<string, string> = { acute: '\u0301', tilde: '\u0303', uml: '\u0308' };
/** HTML a texto simple. */
export const toText = (html = '') => html.replace(/<br\s*\/?>|<\/(p|h\d|li|div)>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z])(acute|tilde|uml);/gi, (_, c, m) => (c + MARK[m.toLowerCase()]).normalize('NFC')).replace(/&(\w+);/g, (all, n) => NAMED[n] ?? all)
  .replace(/[ \t]+/g, ' ').replace(/ *\n\s*/g, '\n').trim();

const capital = (s: string) => s.replace(/\p{L}/u, c => c.toUpperCase());
const shouting = (s: string) => s === s.toUpperCase() && s !== s.toLowerCase();
const sentence = (s: string) => shouting(s) ? s.toLowerCase().replace(/(^|[.?!:] +)([¿¡«"(]*\p{L})/gu, (_, a, b) => a + capital(b)) : s;
const nameCase = (s: string) => shouting(s) ? s.toLowerCase().split(' ').map((w, i) => i && /^(de|del|la|las|los|y|e)$/.test(w) ? w : w.replace(/(^|-)\p{L}/gu, c => c.toUpperCase())).join(' ') : s;
/** «PEREZ, ANA / RUIZ, LUIS» a «Ana Perez, Luis Ruiz». */
export const feriaAuthor = (s: string) => s.split('/').map(p => nameCase(p.split(',').map(x => x.trim()).reverse().join(' ').trim())).filter(Boolean).join(', ');
const latin = (s: string) => /^[\p{Script=Latin}\p{M}\s.,'’-]+$/u.test(s);

/* ---------- Agrupar ---------- */
const titleKey = (s: string) => plain(s).split(/[:([]/)[0].replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const roots = (s: string) => plain(s).split(/[^\p{L}]+/u).filter(w => w.length > 3).map(w => w.slice(0, 4));
const flat = (s: string) => plain(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const MARKED = /(?:^|[\s([,:-])(?:vol(?:umen|ume)?|tomo|t|n|no\.|nro|n[uú]m(?:ero)?|#)\s*[.°º]?\s*(\d{1,4})(?![\p{L}\p{N}])/iu;
/** Separa el número de tomo: «One Piece (vol. 2)», «BATMAN N 17 : EUROPA», «Berserk 3». `note` es el de una saga entre paréntesis, que no forma parte del título. */
export function splitTitle(title: string): { name: string; volume: number | null; sub: string; note: number | null } {
  const mark = title.match(MARKED), saga = title.match(/[([][^)\]]*\p{L}[^)\]]*?\s(\d{1,3})\s*[)\]]/u);
  if (mark) {
    const before = title.slice(0, mark.index).replace(/[\s([,:.-]+$/, ''), after = title.slice(mark.index! + mark[0].length).replace(/^[\s)\],:.-]+/, '');
    return before ? { name: before, volume: Number(mark[1]), sub: after.replace(/[([].*/, '').trim(), note: null } : { name: after, volume: Number(mark[1]), sub: '', note: null };
  }
  // «One Piece 12 (3 en 1)» no es el tomo 12 de la edición normal.
  const special = [...title.matchAll(/[([]([^)\]]*)[)\]]/g)].map(m => m[1]).find(x => /\d\s*en\s*1|maximum|kanzenban|deluxe|[oó]mnibus|integral|master|ultimate|pack/i.test(x)), whole = (name: string) => special ? `${name} ${special}` : name;
  const main = title.replace(/\s*[([](?!\d+[)\]])[^)\]]*[)\]]?/g, '').trim(), end = main.match(/^(.*\p{L}.*?)[\s,.([-]+(\d{1,3})[)\]]?\s*(?::(.*))?$/u);
  if (end) return { name: whole(end[1]), volume: Number(end[2]), sub: (end[3] ?? '').trim(), note: null };
  const [name, ...rest] = main.split(':');
  return { name: name.trim(), volume: null, sub: rest.join(' ').trim(), note: saga ? Number(saga[1]) : null };
}
/** Tipo que se deduce del género que anota la tienda. */
export const kindOf = (genre = ''): WorkKind => /manga/.test(plain(genre)) ? 'Manga' : /\bcomics?\b|novelas? graficas?|historieta/.test(plain(genre)) ? 'Cómic' : 'Libro';
type Named = { title: string; author: string; genre?: string } & Partial<Place>;
export const drawn = (b: Named) => (b.kind ?? kindOf(b.genre)) !== 'Libro';
const nameKey = (name: string) => flat(name).replace(/^(manga|comic) (?=.)/, '');
/** Un tomo titulado solo con el nombre de su serie toma el número de su ficha. */
const split = (b: Named) => { const t = splitTitle(b.title); return t.volume === null && b.volume != null && b.series && nameKey(t.name) === nameKey(b.series) ? { ...t, volume: b.volume } : t; };
const sameAuthor = (a: Named, b: Named) => { const x = roots(a.author), y = roots(b.author); return !x.length || !y.length || x.some(r => y.includes(r)); };
/** Mismo título, mismo tomo y algún nombre parecido: «Dostoyevski» y «Dostoievski» cuentan como iguales. */
export function sameBook(a: Named, b: Named): boolean {
  if (a.kind && b.kind && a.kind !== b.kind) return false;
  const x = split(a), y = split(b), s = flat(x.sub), t = flat(y.sub);
  if (nameKey(x.name) !== nameKey(y.name) || x.volume !== y.volume || (x.note && y.note && x.note !== y.note)) return false;
  // «Sapiens» y «Sapiens: De animales a dioses» son el mismo libro; «Batman» y «Batman: Año uno», no.
  if (s && t ? !s.startsWith(t) && !t.startsWith(s) : s !== t && x.volume === null && (drawn(a) || drawn(b))) return false;
  return sameAuthor(a, b);
}
/** Lo que conviene escribir en el buscador de una tienda. El número de tomo va aparte. */
export function searchTerms(b: Named): { title: string; volume: number | null } {
  const t = split(b), { title } = b;
  if (splitTitle(title).volume !== null && !drawn(b) && !MARKED.test(title)) return { title: title.split(/[:(]/)[0].trim(), volume: null }; // «Fahrenheit 451»
  return { title: t.volume === null && t.sub && drawn(b) ? `${t.name} ${t.sub}` : t.name, volume: t.volume };
}
/** Tipo, serie y tomo que se proponen para una ficha encontrada. */
export function guessPlace(b: { title: string; genre: string }, series: Series[]): Place {
  const { name, volume } = splitTitle(b.title), mine = series.find(s => nameKey(s.title) === nameKey(name)), kind = kindOf(b.genre);
  return volume !== null && (mine || kind !== 'Libro') ? { kind: mine?.kind ?? kind, series: mine?.title ?? name, volume } : { kind, series: '', volume: null };
}
/** Como `sameBook`, pero acepta que un título traiga agregado el de la saga: «El imperio final. Nacidos de la bruma 1». */
export function relatedBook(a: Named, b: Named): boolean {
  if (drawn(a)) return sameBook(a, b);
  const v = split(a).volume, w = split(b).volume;
  if (v !== null && w !== null && v !== w) return false;
  const x = titleKey(a.title), y = titleKey(b.title), short = x.length < y.length ? x : y;
  return `${x} `.startsWith(`${short} `) && `${y} `.startsWith(`${short} `) && sameAuthor(a, b);
}
/** ISBN del enlace guardado cuando es de otra edición; null si calza o no se puede saber. */
export function strayIsbn(url: string | null, isbn: string | null): string | null {
  const other = url && isbn ? findIsbn(url) : null;
  return other && other !== isbn ? other : null;
}
/** Al final quedan las ediciones sin ISBN y las autopublicadas. */
const weight = (e: Found) => (/independently published|createspace/i.test(e.publisher) ? 2 : 0) + (e.isbn ? 0 : 1);
/** Une ediciones repetidas entre fuentes y completa los datos que falten. */
export function mergeEditions(list: Found[]): Found[] {
  const seen = new Map<string, Found>();
  for (const e of list) {
    const key = e.isbn ?? `${plain(e.publisher)}|${e.year}|${e.format}|${e.pages}`, old = seen.get(key);
    seen.set(key, !old ? e : {
      ...old, publisher: old.publisher || e.publisher, year: old.year ?? e.year, pages: old.pages || e.pages, genre: old.genre || e.genre, synopsis: old.synopsis || e.synopsis,
      format: old.format === 'Sin dato' ? e.format : old.format, coverUrl: old.coverUrl?.includes('/b/isbn/') ? e.coverUrl ?? old.coverUrl : old.coverUrl ?? e.coverUrl,
      shop: old.shop ?? e.shop, source: old.source.includes(e.source) ? old.source : `${old.source}, ${e.source}`,
    });
  }
  return [...seen.values()].sort((a, b) => weight(a) - weight(b));
}
export function groupBooks(books: FoundBook[]): FoundBook[] {
  const out: FoundBook[] = [];
  for (const b of books) {
    const i = out.findIndex(o => sameBook(o, b));
    if (i < 0) out.push({ ...b, editions: mergeEditions(b.editions) });
    else out[i] = { ...out[i], author: out[i].author || b.author, editions: mergeEditions([...out[i].editions, ...b.editions]), works: [...out[i].works, ...b.works] };
  }
  return out;
}

/* ---------- Fuentes ---------- */
async function get(url: string, params: Record<string, string>, signal?: AbortSignal): Promise<Raw> {
  const limit = AbortSignal.timeout(15_000), query = new URLSearchParams(params).toString();
  const r = await fetch(query ? `${url}?${query}` : url, { signal: signal ? AbortSignal.any([signal, limit]) : limit, credentials: 'omit' });
  if (!r.ok) throw new Error(`${new URL(url).host} respondió ${r.status}`);
  return r.json();
}
/** La tienda no admite lecturas desde el navegador: responde la función `feria` de Supabase. */
async function askFeria(body: { isbn: string } | { search: string; page?: number; size: number }, signal?: AbortSignal): Promise<Raw> {
  const { data, error } = await supabase!.functions.invoke('feria', { body, signal });
  if (error) throw error;
  return data;
}
const isbnCover = (isbn: string | null) => isbn && `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
async function askComics(q: string, isbn: string | null, page: number, signal?: AbortSignal): Promise<Raw> {
  const { data, error } = await supabase!.functions.invoke('precios', { body: { action: 'comics', title: q, isbn, page }, signal });
  if (error) throw error;
  return data;
}
const olCover = (id: unknown) => Number(id) > 0 ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : null;
const isbnOf = (list: string[] = []) => list.map(toIsbn13).find(Boolean) ?? null;
const single = (e: Found): FoundBook => ({ title: e.title, author: e.author, editions: [e], works: [] });

export function parseOpenLibrary(json: Raw): FoundBook[] {
  return (json.docs ?? []).flatMap((d: Raw) => {
    const e = d.editions?.docs?.[0];
    if (!e?.title || (e.language && !e.language.includes('spa'))) return [];
    const names: string[] = [...new Set<string>(d.author_name ?? [])], known = names.filter(latin);
    const author = known.length === names.length ? known.join(', ') : known[0] ?? (d.author_alternative_name ?? []).find(latin) ?? '';
    const found: Found = {
      title: e.title, author, genre: '', synopsis: '', isbn: isbnOf(e.isbn), publisher: e.publisher?.[0] ?? '', year: toYear(e.publish_date?.[0]),
      pages: 0, format: toFormat(e.format?.[0]), coverUrl: olCover(e.cover_i), source: 'Open Library', olid: e.key,
    };
    return [{ title: found.title, author, editions: [found], works: [{ key: d.key, count: d.editions.numFound ?? 1 }] }];
  });
}
export function parseFeria(json: Raw): FoundBook[] {
  return (json ?? []).flatMap((p: Raw) => {
    const isbn = toIsbn13(p.sku ?? ''), fact = (name: string) => toText((p.attributes ?? []).find((a: Raw) => plain(a.name) === name)?.terms?.[0]?.name);
    if (!isbn || (fact('idioma') && !/espanol|castellano/.test(plain(fact('idioma'))))) return [];
    const title = sentence(toText(p.name)), blurb = toText(p.description).split(/\n?Adquiera /)[0].trim();
    return [single({
      title, author: feriaAuthor(fact('autor')), genre: toText(p.categories?.[0]?.name), synopsis: plain(blurb).startsWith(plain(title)) ? blurb.slice(title.length).trim() : blurb,
      isbn, publisher: nameCase(fact('editorial')), year: toYear(fact('ano edicion')), pages: toPages(fact('paginas')), format: toFormat(fact('encuadernacion')), coverUrl: isbnCover(isbn), source: 'Feria Chilena del Libro',
    })];
  });
}
export function parseGoogle(json: Raw): FoundBook[] {
  return (json.items ?? []).flatMap(({ volumeInfo: v }: Raw) => {
    if (!v?.title || (v.language && !String(v.language).startsWith('es'))) return [];
    const isbn = isbnOf((v.industryIdentifiers ?? []).map((x: Raw) => x.identifier));
    return [single({
      title: v.title, author: (v.authors ?? []).join(', '), genre: '', synopsis: toText(v.description), isbn, publisher: v.publisher ?? '', year: toYear(v.publishedDate),
      pages: toPages(v.pageCount), format: 'Sin dato', coverUrl: v.imageLinks?.thumbnail?.replace('http:', 'https:') ?? isbnCover(isbn), source: 'Google Books',
    })];
  });
}

const SIZE = 12;
const OL_FIELDS = 'key,title,author_name,author_alternative_name,editions,editions.key,editions.title,editions.isbn,editions.publisher,editions.publish_date,editions.language,editions.cover_i,editions.format';
type Source = [string, (q: string, isbn: string | null, page: number, signal?: AbortSignal) => Promise<{ books: FoundBook[]; more: boolean }>];
const sources: Source[] = [
  ['Open Library', async (q, isbn, page, signal) => {
    const j = await get(`${OL}/search.json`, { q: isbn ? `isbn:${isbn}` : `${q.replace(/[:"()[\]{}~^\\/]/g, ' ')} language:spa`, fields: OL_FIELDS, limit: String(SIZE), page: String(page), lang: 'es' }, signal);
    return { books: parseOpenLibrary(j), more: j.numFound > page * SIZE };
  }],
  ...(supabase ? [['Feria Chilena del Libro', async (q, isbn, page, signal) => {
    const j = await askFeria(isbn ? { isbn } : { search: q, page, size: SIZE }, signal);
    return { books: parseFeria(j), more: !isbn && j.length === SIZE };
  }], ['Dame Mi Manga', async (q, isbn, page, signal) => {
    const j = await askComics(q, isbn, page, signal);
    return { books: j.items.map((x: Raw) => single({ ...parseShop(x), source: 'Dame Mi Manga' })), more: j.more };
  }]] satisfies Source[] : []),
  ...(GOOGLE_KEY ? [['Google Books', async (q, isbn, page, signal) => {
    const j = await get('https://www.googleapis.com/books/v1/volumes', { q: isbn ? `isbn:${isbn}` : q, langRestrict: 'es', country: 'CL', printType: 'books', maxResults: String(SIZE), startIndex: String((page - 1) * SIZE), key: GOOGLE_KEY }, signal);
    return { books: parseGoogle(j), more: j.totalItems > page * SIZE };
  }] satisfies Source] : []),
];
export const SOURCES = sources.map(([name]) => name);

export interface SearchPage { books: FoundBook[]; failed: string[]; more: boolean }
/** Consulta todas las fuentes a la vez. Si una falla, las demás igual responden. */
export async function searchCatalog(text: string, page: number, signal?: AbortSignal, from = sources): Promise<SearchPage> {
  const isbn = findIsbn(text), results = await Promise.allSettled(from.map(([, search]) => search(text.trim(), isbn, page, signal)));
  signal?.throwIfAborted();
  const good = results.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
  return { books: rank(groupBooks(good.flatMap(r => r.books)), isbn ? '' : text), more: !isbn && good.some(r => r.more), failed: from.filter((_, i) => results[i].status === 'rejected').map(([name]) => name) };
}
/** Primero los que contienen más palabras de la búsqueda. */
export function rank(books: FoundBook[], text: string): FoundBook[] {
  const words = plain(text).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);
  const score = (b: FoundBook) => { const t = plain(`${b.title} ${b.author}`); return words.filter(w => t.includes(w.slice(0, 5))).length; };
  return books.map(b => ({ b, s: score(b) })).filter(x => !words.length || x.s > 0).sort((a, b) => b.s - a.s).map(x => x.b);
}

/** Convierte en ficha lo que la función `precios` leyó en la página de una tienda. */
export function parseShop(j: Raw): Found {
  const i = j.info ?? {}, isbn = toIsbn13(j.isbn ?? ''), title = sentence(toText(i.title)), author = toText(i.author), blurb = toText(i.synopsis).split(/\n?Adquiera /)[0].trim();
  return {
    title, author: j.store === 'feria' ? feriaAuthor(author) : nameCase(author), genre: capital(sentence(toText(i.genre))), synopsis: plain(blurb).startsWith(plain(title) + '\n') ? blurb.slice(title.length).trim() : blurb,
    isbn, publisher: nameCase(toText(i.publisher)), year: toYear(i.year), pages: toPages(String(i.pages ?? '').match(/\d+/)?.[0]), format: toFormat(i.format),
    coverUrl: i.cover ?? isbnCover(isbn), source: '', shop: { slug: j.store, url: j.url, offers: j.offers ?? [] },
  };
}
export interface LinkResult { found: Found | null; problem: string | null; books: FoundBook[] }
/** Lee el enlace de una tienda y completa con los catálogos lo que falte. Si no se puede leer, busca por su ISBN. */
export async function readLink(url: string, signal?: AbortSignal): Promise<LinkResult> {
  let found: Found | null = null, problem: string | null = null;
  if (supabase) {
    const { data, error } = await supabase.functions.invoke('precios', { body: { action: 'book', url }, signal });
    signal?.throwIfAborted();
    if (data) found = parseShop(data);
    else {
      const context = (error as { context?: unknown }).context, detail = context instanceof Response && context.status === 422 ? await context.json().catch(() => null) as { error?: string } | null : null;
      problem = detail?.error ?? 'No se pudo leer ese enlace. Revisa que la función «precios» esté publicada en Supabase.';
    }
  }
  const isbn = found?.isbn ?? findIsbn(url), whole = found && found.author && found.pages && found.publisher && found.synopsis;
  const books = isbn && !whole ? await searchCatalog(isbn, 1, signal).then(r => r.books, () => []) : [];
  if (found && books.length) {
    const extra = await complete(books[0].editions[0]);
    found = { ...fill(found, extra), author: found.author || books[0].author, genre: found.genre || extra.genre, synopsis: found.synopsis || extra.synopsis };
  }
  return { found, problem, books: found ? [] : books };
}

function parseEdition(e: Raw, book: { title: string; author: string }): Found {
  return {
    title: e.title ?? book.title, author: book.author, genre: '', synopsis: '', isbn: isbnOf([...(e.isbn_13 ?? []), ...(e.isbn_10 ?? [])]), publisher: e.publishers?.[0] ?? '', year: toYear(e.publish_date),
    pages: toPages(e.number_of_pages), format: toFormat(e.physical_format), coverUrl: olCover(e.covers?.[0]), source: 'Open Library', olid: e.key,
  };
}
/** Otras ediciones en español de un resultado. */
export async function moreEditions(book: FoundBook, signal?: AbortSignal): Promise<{ editions: Found[]; failed: boolean }> {
  const works = book.works.filter(w => w.count > 1).slice(0, 2), term = searchTerms({ ...book, genre: book.editions.find(e => e.genre)?.genre }), named = (e: Found) => sameBook({ title: e.title, author: '' }, { title: book.title, author: '' });
  const results = await Promise.allSettled([
    ...(supabase ? [askFeria({ search: [term.title, term.volume].filter(x => x !== null).join(' '), size: 40 }, signal).then(j => parseFeria(j).filter(b => sameBook(b, book)).flatMap(b => b.editions))] : []),
    ...works.map(w => get(`${OL}${w.key}/editions.json`, { limit: '1000' }, signal).then(j =>
      (j.entries as Raw[]).filter(e => e.languages?.some((l: Raw) => l.key === '/languages/spa')).map(e => parseEdition(e, book)).filter(e => term.volume === null || named(e)))),
  ]);
  signal?.throwIfAborted();
  return { editions: mergeEditions([...results.flatMap(r => r.status === 'fulfilled' ? r.value : []), ...book.editions]), failed: results.some(r => r.status === 'rejected') };
}
/** Completa páginas y formato de una edición de Open Library. Si falla, devuelve lo que ya había. */
export async function complete(e: Found): Promise<Found> {
  if (!e.olid || (e.pages && e.format !== 'Sin dato')) return e;
  try { return fill(e, parseEdition(await get(`${OL}${e.olid}.json`, {}), e)); }
  catch { return e; }
}
const fill = (a: Found, b: Found): Found => ({ ...a, isbn: a.isbn ?? b.isbn, publisher: a.publisher || b.publisher, year: a.year ?? b.year, pages: a.pages || b.pages, format: a.format === 'Sin dato' ? b.format : a.format, coverUrl: a.coverUrl ?? b.coverUrl });
