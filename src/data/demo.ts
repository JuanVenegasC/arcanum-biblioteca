/**
 * DATOS DE DEMOSTRACIÓN.
 * Obras, ISBN, editoriales y portadas provienen de Open Library.
 * Precios, stock, despachos, compras, lecturas y páginas de los tomos son ficticios.
 */
import type { Edition, Library, Offer, Work } from './types.ts';

const work = (id: string, title: string, author: string, genre: string, synopsis: string): Work => ({ id, title, author, genre, synopsis, kind: 'Libro', series: '', volume: null });
const volume = (n: number): Work => ({ ...work(`death-note-${n}`, `Death Note ${n}`, 'Tsugumi Ohba, Takeshi Obata', 'Suspenso', ''), kind: 'Manga', series: 'Death Note', volume: n });
const volumes = [1, 2, 3, 4, 5].map(volume);
const ed = (id: string, workId: string, isbn: string, publisher: string, year: number, pages: number, format: Edition['format'], coverId: number): Edition =>
  ({ id, workId, isbn, publisher, year, pages, format, coverUrl: `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` });

let n = 0;
const offer = (editionId: string, storeId: string, prices: [string, number][], shipping: number | null, extra: Partial<Offer> = {}): Offer => ({
  id: `of${++n}`, editionId, storeId, condition: 'Nuevo', listPrice: null, shipping, url: null, inStock: true, checkedAt: '2026-12-26T07:15',
  history: prices.map(([date, price]) => ({ date, price })), ...extra,
});

export const demo: Library = {
  works: [
    work('metamorfosis', 'La metamorfosis', 'Franz Kafka', 'Ficción moderna', 'Gregorio Samsa despierta una mañana convertido en un insecto. Mientras intenta comprender su nuevo cuerpo, su familia pasa de la compasión al rechazo.'),
    work('proceso', 'El proceso', 'Franz Kafka', 'Ficción moderna', 'Josef K. es arrestado sin que nadie le diga de qué se le acusa. Su defensa lo interna en un tribunal inaccesible, regido por normas que nadie explica.'),
    work('crimen', 'Crimen y castigo', 'Fiódor Dostoyevski', 'Clásico ruso', 'En San Petersburgo, el estudiante Raskólnikov asesina a una usurera convencido de que su idea lo justifica. La culpa comienza entonces su propia investigación.'),
    work('extranjero', 'El extranjero', 'Albert Camus', 'Ficción moderna', 'Meursault asiste al entierro de su madre sin mostrar dolor. Poco después comete un crimen, y el juicio parece condenar más su indiferencia que sus actos.'),
    work('1984', '1984', 'George Orwell', 'Distopía', 'Winston Smith reescribe el pasado para el Partido en una sociedad vigilada por el Gran Hermano. Un diario secreto es su primer acto de rebelión.'),
    work('demian', 'Demian', 'Hermann Hesse', 'Novela de formación', 'Emil Sinclair crece entre un hogar luminoso y un mundo oscuro que lo atrae. Su encuentro con Max Demian lo impulsa a buscarse a sí mismo.'),
    work('dorian', 'El retrato de Dorian Gray', 'Oscar Wilde', 'Novela gótica', 'Dorian Gray desea conservar para siempre su juventud. Su deseo se cumple: es su retrato el que envejece y carga con las huellas de sus excesos.'),
    work('montecristo', 'El conde de Montecristo', 'Alejandro Dumas', 'Aventura', 'Traicionado y encarcelado injustamente, Edmundo Dantès escapa, encuentra un tesoro y regresa con otra identidad para ajustar cuentas.'),
    ...volumes,
  ],
  series: [{ id: 'death-note', title: 'Death Note', kind: 'Manga', total: 12 }],
  editions: [
    ed('met-ali', 'metamorfosis', '9788420651361', 'Alianza Editorial', 2011, 128, 'Tapa blanda', 12329696),
    ed('met-plu', 'metamorfosis', '9788415089117', 'Plutón Ediciones', 2010, 128, 'Tapa blanda', 15136882),
    ed('pro-cat', 'proceso', '9788437608563', 'Cátedra', 2004, 308, 'Tapa blanda', 15140535),
    ed('pro-aka', 'proceso', '9788446024064', 'Ediciones Akal', 2007, 224, 'Bolsillo', 14058631),
    ed('cri-ali', 'crimen', '9788413625188', 'Alianza Editorial', 2021, 800, 'Tapa dura', 13455483),
    ed('cri-bla', 'crimen', '9788420665658', 'Alianza Editorial', 2012, 832, 'Tapa blanda', 13456303),
    ed('ext-ali', 'extranjero', '9788420675206', 'Alianza Editorial', 2013, 138, 'Tapa dura', 12722838),
    ed('ext-deb', 'extranjero', '9788466356138', 'Debolsillo', 2021, 119, 'Bolsillo', 12722812),
    ed('84-prh', '1984', '9786073844321', 'Penguin Random House', 2024, 336, 'Tapa dura', 15242775),
    ed('84-boo', '1984', '9788423359394', 'Booket', 2021, 400, 'Bolsillo', 14157174),
    ed('dem-dur', 'demian', '9788491045311', 'Alianza Editorial', 2016, 235, 'Tapa dura', 12569696),
    ed('dem-bla', 'demian', '9788491043638', 'Alianza Editorial', 2016, 187, 'Tapa blanda', 12572548),
    ed('dor-mal', 'dorian', '9788416938780', 'Malpaso Editorial', 2020, 288, 'Tapa dura', 13997978),
    ed('dor-aus', 'dorian', '9788467033939', 'Austral', 2010, 288, 'Tapa blanda', 14042315),
    ed('mon-edi', 'montecristo', '9788497945400', 'Edimat Libros', 2022, 720, 'Tapa dura', 14083360),
    ed('mon-aka', 'montecristo', '9788446043171', 'Ediciones Akal', 2016, 1448, 'Tapa blanda', 14298154),
    ...volumes.map((w): Edition => ({ id: w.id + '-e', workId: w.id, isbn: null, publisher: 'Norma Editorial', year: null, pages: 200, format: 'Tapa blanda', coverUrl: null })),
  ],
  stores: [
    { id: 'buscalibre', slug: 'buscalibre', name: 'Buscalibre', url: 'https://www.buscalibre.cl', mode: 'semi_automatic' },
    { id: 'antartica', slug: 'antartica', name: 'Antártica', url: 'https://www.antartica.cl', mode: 'semi_automatic' },
    { id: 'contrapunto', slug: 'contrapunto', name: 'Contrapunto', url: 'https://contrapunto.cl', mode: 'semi_automatic' },
    { id: 'feria', slug: 'feria', name: 'Feria Chilena del Libro', url: 'https://feriachilenadellibro.cl', mode: 'automatic' },
    { id: 'queleo', slug: 'queleo', name: 'Qué Leo', url: null, mode: 'manual' },
    { id: 'catalonia', slug: 'catalonia', name: 'Catalonia', url: 'https://www.catalonia.cl', mode: 'semi_automatic' },
    { id: 'atico', slug: 'atico', name: 'Ático Libros', url: 'https://aticolibros.cl', mode: 'manual' },
    { id: 'damemimanga', slug: 'damemimanga', name: 'Dame Mi Manga', url: 'https://damemimanga.cl', mode: 'automatic' },
    { id: 'ditelibros', slug: 'ditelibros', name: 'Ditelibros', url: 'https://ditelibros.cl', mode: 'semi_automatic' },
  ],
  offers: [
    offer('cri-ali', 'contrapunto', [['2026-03-02', 28990], ['2026-07-14', 26990], ['2026-10-03', 27990], ['2026-12-24', 22990]], 3490, { listPrice: 28990 }),
    offer('cri-ali', 'buscalibre', [['2026-02-10', 27490], ['2026-08-20', 25990], ['2026-11-27', 23990]], null),
    offer('cri-bla', 'feria', [['2026-02-10', 21990], ['2026-09-01', 24490]], 3990),
    offer('cri-bla', 'antartica', [['2026-05-05', 20990]], 2990, { inStock: false }),
    offer('cri-bla', 'ditelibros', [['2026-06-11', 14990], ['2026-11-02', 12990]], 3500, { condition: 'Usado' }),
    offer('ext-ali', 'feria', [['2026-01-20', 15990], ['2026-06-30', 14990]], 3990),
    offer('ext-deb', 'buscalibre', [['2026-01-20', 11990], ['2026-05-18', 10990], ['2026-12-20', 9490]], 2990, { listPrice: 11990 }),
    offer('ext-deb', 'antartica', [['2026-04-02', 10490]], null),
    offer('ext-deb', 'atico', [['2026-07-09', 6990]], 3200, { condition: 'Usado' }),
    offer('dor-mal', 'contrapunto', [['2026-02-14', 32990], ['2026-08-08', 29990], ['2026-12-22', 26490]], 0, { listPrice: 32990 }),
    offer('dor-mal', 'catalonia', [['2026-04-19', 30990]], null),
    offer('dor-aus', 'feria', [['2026-02-14', 12990], ['2026-10-10', 13990]], 3990, { inStock: false }),
    offer('mon-edi', 'buscalibre', [['2026-06-01', 24990], ['2026-09-15', 21990]], 2990),
    offer('mon-edi', 'atico', [['2026-06-20', 23990]], 3200),
    offer('mon-aka', 'antartica', [['2026-06-01', 52990], ['2026-11-28', 47990]], 0, { listPrice: 52990 }),
    offer('dem-bla', 'contrapunto', [['2026-05-01', 13990]], 3490),
    offer('dem-dur', 'feria', [['2026-05-01', 18990], ['2026-11-15', 17490]], 3990),
  ],
  wishlist: [
    { workId: 'crimen', addedAt: '2026-12-18' }, { workId: 'dorian', addedAt: '2026-12-09' },
    { workId: 'extranjero', addedAt: '2026-10-21' }, { workId: 'montecristo', addedAt: '2026-08-30' }, { workId: 'death-note-4', addedAt: '2026-08-12' },
  ],
  alerts: [
    { id: 'al1', workId: 'crimen', kind: 'any', condition: 'Nuevo', value: null, reference: null, enabled: true },
    { id: 'al2', workId: 'dorian', kind: 'percent', condition: 'Nuevo', value: 10, reference: 29990, enabled: true },
    { id: 'al3', workId: 'montecristo', kind: 'target', condition: 'Nuevo', value: 20000, reference: null, enabled: true },
    { id: 'al4', workId: 'extranjero', kind: 'any', condition: 'Nuevo', value: null, reference: null, enabled: false },
  ],
  notices: [
    { id: 'no1', workId: 'crimen', offerId: 'of1', kind: 'any', before: 23990, after: 22990, date: '2026-12-24', read: false },
    { id: 'no2', workId: 'dorian', offerId: 'of10', kind: 'percent', before: 29990, after: 26490, date: '2026-12-22', read: false },
    { id: 'no3', workId: 'crimen', offerId: 'of2', kind: 'any', before: 24490, after: 23990, date: '2026-11-27', read: true },
  ],
  copies: [
    { id: 'co1', editionId: '84-prh', acquisition: 'Compra', condition: 'Nuevo', storeId: 'contrapunto', price: 19990, shipping: 3490, date: '2026-12-03' },
    { id: 'co2', editionId: 'met-ali', acquisition: 'Compra', condition: 'Nuevo', storeId: 'feria', price: 11990, shipping: 0, date: '2026-03-04' },
    { id: 'co3', editionId: 'met-plu', acquisition: 'Regalo', condition: 'Nuevo', storeId: null, price: null, shipping: null, date: '2026-09-18' },
    { id: 'co4', editionId: 'pro-cat', acquisition: 'Compra', condition: 'Usado', storeId: 'ditelibros', price: 8990, shipping: 3200, date: '2025-11-02' },
    ...[1, 2, 3].map(n => ({ id: `co-dn${n}`, editionId: `death-note-${n}-e`, acquisition: 'Regalo' as const, condition: 'Nuevo' as const, storeId: null, price: null, shipping: null, date: '2025-10-05' })),
  ],
  readings: [
    { id: 're-dn1', workId: 'death-note-1', editionId: 'death-note-1-e', status: 'Leído', page: 200, start: '2026-06-06', end: '2026-06-07' },
    { id: 're1', workId: 'dorian', editionId: 'dor-aus', status: 'Leído', page: 288, start: '2025-08-02', end: '2025-09-12' },
    { id: 're2', workId: 'proceso', editionId: 'pro-cat', status: 'Pausado', page: 164, start: '2025-11-20', end: null },
    { id: 're3', workId: 'metamorfosis', editionId: 'met-ali', status: 'Leído', page: 128, start: '2026-03-08', end: '2026-03-22' },
    { id: 're4', workId: 'extranjero', editionId: 'ext-deb', status: 'Leído', page: 119, start: '2026-09-28', end: '2026-10-16' },
    { id: 're5', workId: '1984', editionId: '84-prh', status: 'Leyendo', page: 192, start: '2026-12-05', end: null },
  ],
  advances: ([
    ['re-dn1', '2026-06-07', 0, 200],
    ['re1', '2025-08-20', 0, 150], ['re1', '2025-09-12', 150, 288], ['re2', '2025-11-28', 0, 60], ['re2', '2025-12-19', 60, 110],
    ['re2', '2026-01-17', 110, 164], ['re3', '2026-03-14', 0, 70], ['re3', '2026-03-22', 70, 128], ['re4', '2026-09-30', 0, 34],
    ['re4', '2026-10-16', 34, 119], ['re5', '2026-12-09', 0, 58], ['re5', '2026-12-16', 58, 121], ['re5', '2026-12-23', 121, 192],
  ] as const).map(([readingId, date, from, to], i) => ({ id: `av${i}`, readingId, date, from, to })),
  collections: [
    { id: 'c1', name: 'Universo Kafka', workIds: ['metamorfosis', 'proceso'] },
    { id: 'c2', name: 'Para releer', workIds: ['1984'] },
  ],
  syncs: [],
  settings: { name: 'Alex', goalBooks: 6, goalPages: 1500, budget: 40000, comuna: '', hidden: [], theme: 'dark', autoAlert: true, onboarded: true },
};
