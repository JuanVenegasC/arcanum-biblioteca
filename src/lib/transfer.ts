/** Exportar e importar la biblioteca. Funciones puras: ordenan tablas y calculan qué falta agregar. Se prueban en tests/transfer.test.mjs. */
import type { Acquisition, AlertKind, Condition, Copy, Edition, Format, Library, Offer, Place, Reading, Status, WorkKind } from '../data/types.ts';
import { priceOf } from './calc.ts';
import { sameBook, toFormat, toIsbn13 } from './catalog.ts';
import { plain } from './format.ts';

export type Cell = string | number | boolean | Date | null | undefined;
export type Table = Cell[][];
/** Una tabla por hoja. Un CSV tiene solo «Libros». */
export type Tables = Record<string, Table>;

/* ---------- Columnas ---------- */
/** Título de cada columna y otros nombres que se aceptan al importar, incluidos los de Goodreads. */
const BOOK = {
  title: ['Título', 'title', 'nombre', 'libro'], author: ['Autoría', 'autor', 'autora', 'autores', 'author', 'authors'], genre: ['Géneros', 'genero', 'genre', 'categoria', 'tema'],
  kind: ['Tipo', 'tipo de libro'], series: ['Serie', 'saga', 'series'], volume: ['Tomo', 'volumen', 'numero de tomo', 'volume'], total: ['Tomos de la serie'],
  isbn: ['ISBN', 'isbn 13', 'isbn13'], publisher: ['Editorial', 'publisher', 'sello'], year: ['Año', 'year published', 'year', 'ano de publicacion'], pages: ['Páginas', 'number of pages', 'pages', 'n de paginas', 'numero de paginas'],
  format: ['Formato', 'binding', 'format', 'encuadernacion', 'tapa'], wish: ['Wishlist', 'en wishlist', 'lista de deseos', 'por comprar'], collections: ['Colecciones', 'coleccion'],
  acquisition: ['Adquisición', 'lo tengo', 'en mi biblioteca', 'forma de adquisicion'], condition: ['Condición', 'estado del libro', 'condition'], acquired: ['Fecha de adquisición', 'fecha de compra', 'purchase date'], store: ['Librería', 'tienda', 'purchase location'],
  price: ['Precio pagado', 'precio'], shipping: ['Despacho pagado', 'despacho', 'envio'], status: ['Estado de lectura', 'lectura', 'estado', 'exclusive shelf'], page: ['Página actual', 'pagina'],
  start: ['Inicio de lectura', 'inicio'], end: ['Fin de lectura', 'fin', 'termino', 'fecha de termino', 'date read'], synopsis: ['Sinopsis', 'description', 'resumen'], cover: ['Portada', 'cover'],
  edition: ['N° de edición'], reading: ['N° de lectura'], added: ['Date added'],
} as const;
const ADVANCE = { reading: BOOK.reading, title: ['Título'], date: ['Fecha'], from: ['Desde'], to: ['Hasta'] } as const;
const OFFER = {
  offer: ['N° de precio'], edition: BOOK.edition, title: ['Título'], isbn: ['ISBN'], store: ['Librería'], condition: ['Condición'], price: ['Precio'], list: ['Precio normal'], shipping: ['Despacho'],
  stock: ['Stock'], url: ['Enlace'], checked: ['Revisado'],
} as const;
const HISTORY = { offer: OFFER.offer, title: ['Título'], date: ['Fecha'], price: ['Precio'] } as const;
const ALERT = { title: ['Título'], author: ['Autoría'], kind: ['Tipo'], condition: ['Condición'], value: ['Valor'], reference: ['Referencia'], enabled: ['Activa'] } as const;
const KIND: Record<AlertKind, string> = { any: 'Cualquier bajada', percent: 'Bajada porcentual', target: 'Precio objetivo' };

type Columns = Record<string, readonly string[]>;
type Values<C extends Columns> = Partial<Record<keyof C, Cell>>;
/** Columnas que solo sirven para leer otros formatos no se escriben. */
const head = (columns: Columns) => Object.keys(columns).filter(k => k !== 'added');
const table = <C extends Columns>(columns: C, rows: Values<C>[]): Table => [head(columns).map(k => columns[k][0]), ...rows.map(r => head(columns).map(k => r[k as keyof C] ?? null))];

/* ---------- Exportar ---------- */
const yes = (v: boolean | null) => v === null ? '' : v ? 'Sí' : 'No';
/** «978-…» en vez de solo cifras: Excel redondea los números largos y arruinaría el ISBN. */
const writeIsbn = (isbn: string | null) => isbn && `${isbn.slice(0, 3)}-${isbn.slice(3)}`;
const known = (text: string, empty: string) => text === empty ? '' : text.split(/,\s*/).join('; ');
export function toTables(l: Library): Tables {
  const work = new Map(l.works.map(w => [w.id, w])), edition = new Map(l.editions.map(e => [e.id, e])), n = <T extends { id: string }>(list: T[]) => new Map(list.map((x, i) => [x.id, i + 1]));
  const nEdition = n(l.editions), nReading = n(l.readings), nOffer = n(l.offers), store = new Map(l.stores.map(s => [s.id, s.name]));
  const wished = new Map(l.wishlist.map(w => [w.workId, w.addedAt])), copies = Map.groupBy(l.copies, c => c.editionId), readings = Map.groupBy(l.readings, r => r.editionId), editions = Map.groupBy(l.editions, e => e.workId);
  const titleOf = (editionId: string) => work.get(edition.get(editionId)!.workId)!.title;
  const total = new Map(l.series.map(s => [s.kind + s.title, s.total]));
  const books: Values<typeof BOOK>[] = l.works.flatMap(w => (editions.get(w.id) ?? []).flatMap(e => {
    // Un ejemplar o una lectura más del mismo libro ocupa otra fila.
    const cs = copies.get(e.id) ?? [], rs = readings.get(e.id) ?? [];
    return Array.from({ length: Math.max(1, cs.length, rs.length) }, (_, i) => {
      const c = cs[i] as Copy | undefined, r = rs[i] as Reading | undefined;
      return {
        title: w.title, author: known(w.author, 'Autor sin dato'), genre: known(w.genre, 'Sin género'), synopsis: i ? '' : w.synopsis, kind: w.kind, series: w.series, volume: w.volume, total: total.get(w.kind + w.series),
        isbn: writeIsbn(e.isbn), publisher: e.publisher, year: e.year, pages: e.pages || null, format: e.format === 'Sin dato' ? '' : e.format, cover: e.coverUrl, edition: nEdition.get(e.id),
        wish: wished.get(w.id), collections: l.collections.filter(x => x.workIds.includes(w.id)).map(x => x.name).join('; '),
        acquisition: c?.acquisition, condition: c?.condition, acquired: c?.date, store: c?.storeId && store.get(c.storeId), price: c?.price, shipping: c?.shipping,
        status: r?.status, page: r?.page, start: r?.start, end: r?.end, reading: r && nReading.get(r.id),
      };
    });
  }));
  const reading = new Map(l.readings.map(r => [r.id, r]));
  return {
    Libros: table(BOOK, books),
    Avances: table(ADVANCE, l.advances.map(a => ({ reading: nReading.get(a.readingId), title: titleOf(reading.get(a.readingId)!.editionId), date: a.date, from: a.from, to: a.to }))),
    Precios: table(OFFER, l.offers.map(o => ({
      offer: nOffer.get(o.id), edition: nEdition.get(o.editionId), title: titleOf(o.editionId), isbn: writeIsbn(edition.get(o.editionId)!.isbn), store: store.get(o.storeId), condition: o.condition,
      price: priceOf(o), list: o.listPrice, shipping: o.shipping, stock: yes(o.inStock), url: o.url, checked: o.checkedAt,
    }))),
    Historial: table(HISTORY, l.offers.flatMap(o => o.history.map(h => ({ offer: nOffer.get(o.id), title: titleOf(o.editionId), date: h.date, price: h.price })))),
    Alertas: table(ALERT, l.alerts.map(a => ({ title: work.get(a.workId)!.title, author: known(work.get(a.workId)!.author, 'Autor sin dato'), kind: KIND[a.kind], condition: a.condition, value: a.value, reference: a.reference, enabled: yes(a.enabled) }))),
  };
}
/** Planilla vacía, con una hoja que explica cada columna. */
export function template(): Tables {
  const help: [keyof typeof BOOK, string][] = [
    ['title', 'Obligatorio. Es lo único que no puede faltar.'], ['author', 'Nombre Apellido. Separa varias personas con punto y coma.'], ['genre', 'Separa varios con punto y coma.'], ['kind', 'Libro, Manga o Cómic. Vacío equivale a Libro.'], ['series', 'Nombre de la serie o saga, si pertenece a una.'], ['volume', 'Número de tomo dentro de la serie.'], ['total', 'Cuántos tomos tiene la serie, si lo sabes.'], ['isbn', 'Ayuda a reconocer la edición exacta. Se aceptan guiones.'],
    ['publisher', 'Texto.'], ['year', 'Año de la edición.'], ['pages', 'Necesario para registrar una lectura.'], ['format', 'Tapa dura, Tapa blanda o Bolsillo.'],
    ['wish', 'Sí, o la fecha en que lo agregaste, si quieres comprarlo.'], ['collections', 'Separa varias con punto y coma.'],
    ['acquisition', 'Compra, Regalo u Otro, si ya tienes el libro.'], ['condition', 'Nuevo o Usado. Vacío equivale a Nuevo.'], ['acquired', 'DD/MM/AAAA. Vacío equivale a hoy.'], ['store', 'Una de las librerías de Arcanum. Necesaria para registrar una compra.'], ['price', 'Pesos, sin decimales.'], ['shipping', 'Pesos. Vacío si no lo sabes, 0 si fue gratis.'],
    ['status', 'Quiero leer, Leyendo, Leído, Pausado o Abandonado.'], ['page', 'Última página leída.'], ['start', 'DD/MM/AAAA.'], ['end', 'DD/MM/AAAA. Obligatorio si el estado es Leído.'],
  ];
  return { Libros: [help.map(([k]) => BOOK[k][0])], Ayuda: [['Columna', 'Qué escribir'], ...help.map(([k, text]) => [BOOK[k][0], text])] };
}

/* ---------- CSV ---------- */
/** Separado por punto y coma y con marca UTF-8, que es como lo abre bien Excel en español. */
export function toCsv(rows: Table): string {
  const cell = (v: Cell) => {
    // Un texto que empieza como fórmula se ejecutaría al abrir el archivo en Excel.
    const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v ?? '');
    return /[";\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '\uFEFF' + rows.map(r => r.map(cell).join(';')).join('\r\n') + '\r\n';
}
export function parseCsv(text: string): Table {
  const s = text.replace(/^\uFEFF/, ''), first = s.replace(/"(?:[^"]|"")*"/g, '').split(/\r?\n/, 1)[0];
  const separator = [';', ',', '\t'].map(c => [first.split(c).length, c] as const).sort((a, b) => b[0] - a[0])[0][1];
  const rows: string[][] = [[]];
  let value = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') value += c; else if (s[i + 1] === '"') { value += c; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === separator) { rows.at(-1)!.push(value); value = ''; }
    else if (c === '\n') { rows.at(-1)!.push(value.replace(/\r$/, '')); value = ''; rows.push([]); }
    else value += c;
  }
  rows.at(-1)!.push(value);
  return rows.filter(r => r.some(x => x.trim()));
}
/** Excel guarda los CSV en español con otra codificación si no se le pide UTF-8. */
export function decode(bytes: ArrayBuffer): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/* ---------- Leer celdas ---------- */
const words = (s: string) => plain(s).replace(/[^a-z0-9]+/g, ' ').trim();
const text = (v: Cell): string => v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').trim().replace(/^="(.*)"$/, '$1').replace(/^'(?=[=+\-@])/, '');
const list = (s: string) => s.split(s.includes(';') ? ';' : ',').map(x => x.trim()).filter(Boolean);
/** null: vacía. undefined: no se entiende. */
function date(s: string): string | null | undefined {
  if (!s) return null;
  const a = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/), b = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/);
  const [y, m, d] = a ? a.slice(1) : b ? b.slice(1).reverse() : [], iso = `${y}-${m?.padStart(2, '0')}-${d?.padStart(2, '0')}`, real = new Date(iso + 'T12:00:00Z');
  return y && Number(y) >= 1900 && !Number.isNaN(+real) && real.toISOString().startsWith(iso) ? iso : undefined;
}
function whole(s: string): number | null | undefined {
  if (!s) return null;
  const t = s.replace(/^\$\s*/, ''), n = Number(/^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(t) ? t.replace(/[.,]/g, '') : t);
  return Number.isSafeInteger(n) && n >= 0 && n <= 2_000_000_000 ? n : undefined;
}
const truthy = (s: string) => /^(si|s|x|yes|true|1|verdadero)$/.test(words(s));
const STATUS: [RegExp, Status][] = [[/^(leido|read|terminado)$/, 'Leído'], [/^(leyendo|currently reading|reading|en curso)$/, 'Leyendo'], [/^(quiero leer|por leer|pendiente)$/, 'Quiero leer'], [/^(pausado|en pausa)$/, 'Pausado'], [/^(abandonado|abandoned|dnf)$/, 'Abandonado']];

interface Row { n: number; get: (key: string) => string }
function rowsOf(columns: Columns, data: Table | undefined): { rows: Row[]; has: (key: string) => boolean } {
  const header = (data?.[0] ?? []).map(c => words(text(c))), at = new Map(Object.entries(columns).map(([k, names]) => [k, names.map(x => header.indexOf(words(x))).find(i => i >= 0) ?? -1]));
  // Goodreads trae dos columnas: ISBN, de 10 cifras, e ISBN13.
  if (header.includes('isbn13')) at.set('isbn', header.indexOf('isbn13'));
  return { has: k => at.get(k)! >= 0, rows: (data ?? []).slice(1).map((r, i) => ({ n: i + 2, get: (k: string) => { const c = at.get(k)!; return c < 0 ? '' : text(r[c]); } })).filter(r => [...at.keys()].some(k => r.get(k))) };
}

/* ---------- Importar ---------- */
export interface PlanAlert { kind: AlertKind; condition: Condition; value: number | null; reference: number | null; enabled: boolean }
/** Lo que se agregará. Un `id` indica algo que ya existe; los demás se enlazan por su posición. */
export interface Plan {
  books: (Place & { /** Tomos que tiene la serie. */ seriesTotal: number | null; id: string | null; title: string; authors: string[]; genres: string[]; synopsis: string; wish: string | null; alerts: PlanAlert[] | null; collections: string[] })[];
  editions: (Omit<Edition, 'id' | 'workId' | 'source'> & { id: string | null; book: number })[];
  copies: (Omit<Copy, 'id' | 'editionId'> & { edition: number })[];
  readings: (Omit<Reading, 'id' | 'workId' | 'editionId'> & { edition: number; pages: number; advances: { date: string; from: number; to: number }[] })[];
  offers: (Omit<Offer, 'id' | 'editionId'> & { edition: number; price: number })[];
}
export interface Issue { sheet: string; row: number; text: string }
export interface Review { plan: Plan; issues: Issue[]; undated: number; counts: { books: number; editions: number; copies: number; readings: number; offers: number; wishes: number; collections: number }; total: number }
const OPEN: Status[] = ['Quiero leer', 'Leyendo', 'Pausado'];
export const LIMIT = 5000;

/** Compara el archivo con la biblioteca y prepara solo lo que falta. Nunca cambia ni borra lo que ya existe. */
export function review(tables: Tables, l: Library, today: string): Review {
  const books = tables.Libros ?? Object.values(tables)[0], sheet = 'Libros', { rows, has } = rowsOf(BOOK, books);
  if (!has('title')) throw new Error('No encontré una columna llamada «Título». Descarga la planilla para ver el formato.');
  if (!rows.length) throw new Error('El archivo no tiene libros.');
  if (rows.length > LIMIT) throw new Error(`El archivo tiene más de ${LIMIT} filas. Divídelo en partes.`);
  const plan: Plan = { books: [], editions: [], copies: [], readings: [], offers: [] }, issues: Issue[] = [];
  const stores = new Map(l.stores.flatMap(s => [[words(s.name), s], [s.slug, s]] as const));
  let undated = 0;

  // Libros y ediciones: primero por ISBN; si no, por título completo y autoría.
  const byTitle = new Map<string, { book: number; author: string; kind: WorkKind }[]>(), bookOf = new Map<string, number>(), byIsbn = new Map<string, number>(), numbered = new Map<string, number>(), readingAt = new Map<string, Plan['readings'][number]>();
  const libTitles = Map.groupBy(l.works, w => words(w.title)), libIsbn = new Map(l.editions.filter(e => e.isbn).map(e => [e.isbn!, e])), libEditions = Map.groupBy(l.editions, e => e.workId);
  const authors = (a: string, b: string) => sameBook({ title: '', author: a === 'Autor sin dato' ? '' : a }, { title: '', author: b });
  const oldBook = (id: string) => { let b = bookOf.get(id); if (b === undefined) { const w = l.works.find(x => x.id === id)!; b = plan.books.push({ id, title: w.title, kind: w.kind, series: w.series, volume: w.volume, seriesTotal: null, authors: [], genres: [], synopsis: '', wish: null, alerts: null, collections: [] }) - 1; bookOf.set(id, b); } return b; };
  const editionIndex = new Map<string, number>();
  const oldEdition = (e: Edition) => { let i = editionIndex.get(e.id); if (i === undefined) { i = plan.editions.push({ id: e.id, book: oldBook(e.workId), isbn: e.isbn, publisher: e.publisher, year: e.year, pages: e.pages, format: e.format, coverUrl: e.coverUrl }) - 1; editionIndex.set(e.id, i); } return i; };
  const findBook = (title: string, author: string, kind?: WorkKind): number | undefined => {
    const old = libTitles.get(words(title))?.find(w => authors(w.author, author) && (!kind || w.kind === kind));
    return old ? oldBook(old.id) : byTitle.get(words(title))?.find(b => authors(b.author, author) && (!kind || b.kind === kind))?.book;
  };
  const spot = (p: Place) => [p.kind, p.series.toLowerCase(), p.volume].join('|'), spots = new Set(l.works.filter(w => w.volume !== null).map(spot));
  const spare = new Map<string, number>(), copyKey = (edition: string, c: Omit<Copy, 'id' | 'editionId'>) => [edition, c.acquisition, c.condition, c.date, c.price, c.storeId].join('|');
  for (const c of l.copies) { const k = copyKey(c.editionId, c); spare.set(k, (spare.get(k) ?? 0) + 1); }
  const libReadings = Map.groupBy(l.readings, r => r.workId), busy = new Set(l.readings.filter(r => OPEN.includes(r.status)).map(r => r.workId)), busyNew = new Set<number>();
  const owned = new Set(l.copies.map(c => l.editions.find(e => e.id === c.editionId)!.workId)), wished = new Set(l.wishlist.map(w => w.workId));

  for (const { n, get } of rows) {
    const warn = (t: string) => issues.push({ sheet, row: n, text: t }), title = get('title'), author = list(get('author')).join(', ');
    if (!title) { warn('No tiene título. Esta fila no se importará.'); continue; }
    const day = (key: string, name: string) => { const d = date(get(key)); if (d === undefined) warn(`No entendí la fecha «${get(key)}» en ${name}.`); return d ?? null; };
    const amount = (key: string, name: string) => { const v = whole(get(key)); if (v === undefined) warn(`No entendí «${get(key)}» en ${name}.`); return v ?? null; };
    const raw = get('isbn'), isbn = raw ? toIsbn13(raw) : null;
    if (raw && !isbn) warn(/e\+/i.test(raw) ? 'Excel recortó el ISBN. Se importará sin él.' : `El ISBN «${raw}» no es válido. Se importará sin él.`);

    // Edición
    const year = amount('year', 'Año'), cover = get('cover'), format: Format = toFormat(get('format')), pages = amount('pages', 'Páginas') ?? 0, publisher = get('publisher');
    const same = (e: { isbn: string | null; publisher: string; year: number | null; pages: number; format: Format }) => (!isbn || !e.isbn) && words(e.publisher) === words(publisher) && e.year === year && e.pages === pages && e.format === format;
    let edition = isbn ? byIsbn.get(isbn) ?? (libIsbn.has(isbn) ? oldEdition(libIsbn.get(isbn)!) : undefined) : undefined;
    if (edition === undefined) {
      const type = words(get('kind')), kind: WorkKind = /^manga/.test(type) ? 'Manga' : /comic|novela grafica|historieta/.test(type) ? 'Cómic' : 'Libro';
      let book = findBook(title, author, type ? kind : undefined);
      if (book === undefined) {
        const number = (key: string, name: string, min: number) => { const v = get(key).replace(/^#/, ''), n = whole(v); if (v && (n == null || n < min || n > 2000)) { warn(`No entendí «${v}» en ${name}.`); return null; } return n ?? null; };
        const place: Place = { kind, series: get('series'), volume: get('series') ? number('volume', 'Tomo', 0) : null };
        if (!place.series && get('volume')) warn('Para guardar el tomo falta el nombre de la serie.');
        if (place.volume !== null && spots.has(spot(place))) { warn(`El tomo ${place.volume} de ${place.series} ya existe con otro título. Este entrará a la serie sin número.`); place.volume = null; }
        if (place.volume !== null) spots.add(spot(place));
        book = plan.books.push({ id: null, title, ...place, seriesTotal: place.series ? number('total', 'Tomos de la serie', 1) : null, authors: list(get('author')), genres: list(get('genre')), synopsis: get('synopsis'), wish: null, alerts: null, collections: [] }) - 1;
        byTitle.set(words(title), [...byTitle.get(words(title)) ?? [], { book, author, kind }]);
      }
      const id = plan.books[book].id, bare = !isbn && !publisher && !year && !pages && format === 'Sin dato';
      // Una fila sin datos de edición se refiere a la que ya hay.
      const twin = id ? libEditions.get(id)?.find(e => bare || (!isbn && !e.isbn && same(e))) : undefined;
      const mine = isbn ? -1 : plan.editions.findIndex(e => e.book === book && !e.id && (bare || (!e.isbn && same(e))));
      if (twin) edition = oldEdition(twin);
      else if (mine >= 0) edition = mine;
      else edition = plan.editions.push({ id: null, book, isbn, publisher, year: year && year >= 1400 && year <= 2200 ? year : null, pages, format, coverUrl: cover.startsWith('https://') ? cover : null }) - 1;
    }
    if (isbn) byIsbn.set(isbn, edition);
    if (get('edition')) numbered.set(get('edition'), edition);
    const e = plan.editions[edition], b = plan.books[e.book];
    for (const name of list(get('collections'))) if (!b.collections.includes(name) && !(b.id && l.collections.some(c => c.name === name && c.workIds.includes(b.id!)))) b.collections.push(name);

    // Wishlist. Un libro que ya tenías y compraste no vuelve a ella.
    const shelf = words(get('status')), toRead = shelf === 'to read', mark = get('wish');
    if ((toRead || (mark && !/^(no|0|false|falso)$/.test(words(mark)))) && !b.wish && !(b.id && (wished.has(b.id) || owned.has(b.id)))) {
      const when = toRead && !mark ? date(get('added')) : truthy(mark) ? null : date(mark);
      if (when === undefined && !toRead) warn(`No entendí «${mark}» en Wishlist. Escribe Sí o una fecha.`); else b.wish = when ?? today;
    }

    // Ejemplar
    const kind = words(get('acquisition'));
    if ((kind && kind !== 'no') || get('acquired') || get('price')) {
      const when = day('acquired', 'Fecha de adquisición'), price = amount('price', 'Precio pagado'), shipping = amount('shipping', 'Despacho pagado'), shop = stores.get(words(get('store')));
      let acquisition: Acquisition = /^(compra|comprado|purchase)/.test(kind) || (!kind && price !== null) ? 'Compra' : /^(regalo|gift)/.test(kind) ? 'Regalo' : 'Otro';
      if (acquisition === 'Compra' && (!shop || price === null)) { warn(!shop && get('store') ? `«${get('store')}» no es una de las librerías de Arcanum. El libro entrará a tu biblioteca sin la compra.` : 'A la compra le falta la librería o el precio. El libro entrará a tu biblioteca sin la compra.'); acquisition = 'Otro'; }
      const buy = acquisition === 'Compra', copy = { acquisition, condition: (/^(usad|used|segunda)/.test(words(get('condition'))) ? 'Usado' : 'Nuevo') as Condition, date: when ?? today, storeId: buy ? shop!.id : null, price: buy ? price : null, shipping: buy ? shipping : null };
      const k = e.id && copyKey(e.id, copy), left = k ? spare.get(k) ?? 0 : 0;
      // Sin fecha no se puede distinguir de un ejemplar que ya está.
      if (left) spare.set(k!, left - 1);
      else if (when || !(e.id && l.copies.some(c => c.editionId === e.id))) { plan.copies.push({ edition, ...copy }); if (!when) undated++; }
    }

    // Lectura
    if (shelf && !toRead) {
      const status = STATUS.find(([r]) => r.test(shelf))?.[1], start = day('start', 'Inicio de lectura'), finish = day('end', 'Fin de lectura'), end = status === 'Leído' ? finish : null, total = e.pages || pages;
      const before = b.id ? libReadings.get(b.id) ?? [] : [], open = status && OPEN.includes(status);
      if (!status) warn(`No conozco el estado de lectura «${get('status')}».`);
      else if (before.some(r => (r.start === start && r.end === end) || (!start && !end) || (start && r.start === start))) { /* ya está */ }
      else if (!total) warn('Para registrar la lectura faltan las páginas del libro.');
      else if (status === 'Leído' && !end) warn('Para registrarlo como leído falta la fecha de fin de lectura.');
      else if (start && end && end < start) warn('El fin de la lectura es anterior a su inicio. No se importará esa lectura.');
      else if (open && (b.id ? busy.has(b.id) : busyNew.has(e.book))) warn('Ese libro ya tiene una lectura en curso. No se importará otra.');
      else {
        if (open) if (b.id) busy.add(b.id); else busyNew.add(e.book);
        const page = status === 'Leído' ? total : Math.min(total, amount('page', 'Página actual') ?? 0), item = { edition, status, page, start, end, pages: total, advances: [] };
        plan.readings.push(item);
        if (get('reading')) readingAt.set(get('reading'), item);
      }
    }
  }

  // Avances con fecha. Sin ellos, una lectura terminada cuenta sus páginas el día en que terminó.
  for (const { n, get } of rowsOf(ADVANCE, tables.Avances).rows) {
    const r = readingAt.get(get('reading')), when = date(get('date')), from = whole(get('from')), to = whole(get('to'));
    if (!r) continue;
    if (!when || from == null || to == null || from === to) issues.push({ sheet: 'Avances', row: n, text: 'Falta la fecha o las páginas de este avance.' });
    else r.advances.push({ date: when, from, to });
  }
  for (const r of plan.readings) if (r.status === 'Leído' && !r.advances.length) r.advances.push({ date: r.end!, from: 0, to: r.page });
  const order = [...readingAt].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, r]) => r);
  plan.readings = [...order, ...plan.readings.filter(r => !order.includes(r))];

  // Precios guardados y su historial
  const history = Map.groupBy(rowsOf(HISTORY, tables.Historial).rows, r => r.get('offer'));
  const offerKey = (o: { storeId: string; condition: Condition; url: string | null }, edition: string) => [edition, o.storeId, o.condition, o.url ?? ''].join('|'), taken = new Set(l.offers.map(o => offerKey(o, o.editionId)));
  for (const { n, get } of rowsOf(OFFER, tables.Precios).rows) {
    const edition = numbered.get(get('edition')) ?? byIsbn.get(toIsbn13(get('isbn')) ?? ''), store = stores.get(words(get('store'))), price = whole(get('price')), url = get('url').startsWith('https://') ? get('url') : null;
    if (edition === undefined || !store || !price) { issues.push({ sheet: 'Precios', row: n, text: 'No reconocí el libro, la librería o el precio.' }); continue; }
    const condition: Condition = get('condition') === 'Usado' ? 'Usado' : 'Nuevo', checked = get('checked').match(/^\d{4}-\d\d-\d\dT\d\d:\d\d/)?.[0], id = plan.editions[edition].id, key = offerKey({ storeId: store.id, condition, url }, id ?? `nueva ${edition}`);
    if (taken.has(key)) continue;
    taken.add(key);
    const points = (history.get(get('offer')) ?? []).flatMap(h => { const d = date(h.get('date')), p = whole(h.get('price')); return d && p ? [{ date: d, price: p }] : []; });
    plan.offers.push({ edition, storeId: store.id, condition, price, listPrice: whole(get('list')) || null, shipping: whole(get('shipping')) ?? null, inStock: get('stock') ? truthy(get('stock')) : null, url, checkedAt: checked ?? `${date(get('checked')) ?? today}T00:00`, history: points });
  }

  // Alertas: solo de los libros que entran ahora a la wishlist.
  if (tables.Alertas) for (const b of plan.books) if (b.wish) b.alerts = [];
  for (const { n, get } of rowsOf(ALERT, tables.Alertas).rows) {
    const book = findBook(get('title'), list(get('author')).join(', ')), kind = (Object.keys(KIND) as AlertKind[]).find(k => words(KIND[k]) === words(get('kind'))), value = kind === 'any' ? null : Number(get('value')) || null, reference = whole(get('reference')) || null;
    const target = book === undefined ? undefined : plan.books[book].alerts;
    if (!kind || (kind !== 'any' && !value) || (kind === 'percent' && (value! >= 100 || !reference))) { issues.push({ sheet: 'Alertas', row: n, text: 'Los datos de esta alerta están incompletos.' }); continue; }
    const condition: Condition = get('condition') === 'Usado' ? 'Usado' : 'Nuevo';
    if (target && !target.some(a => a.kind === kind && a.condition === condition)) target.push({ kind, condition, value: kind === 'target' ? Math.round(value!) : value, reference, enabled: get('enabled') !== 'No' });
  }

  const counts = {
    books: plan.books.filter(b => !b.id).length, editions: plan.editions.filter(e => !e.id && plan.books[e.book].id).length, copies: plan.copies.length, readings: plan.readings.length, offers: plan.offers.length,
    wishes: plan.books.filter(b => b.wish).length, collections: plan.books.reduce((s, b) => s + b.collections.length, 0),
  };
  // Las ediciones adicionales de un libro nuevo no se anuncian aparte.
  return { plan, issues, undated, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}
