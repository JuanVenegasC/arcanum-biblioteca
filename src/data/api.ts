/** Lectura y escritura en Supabase. Traduce entre las tablas y los tipos de la aplicación. */
import { inChile, TODAY } from '../lib/env.ts';
import { db } from '../lib/supabase.ts';
import { copiesOf, editionsOf, readingOf, workById } from './actions.ts';
import type { Plan } from '../lib/transfer.ts';
import type { Acquisition, AlertKind, AlertRule, Batch, Condition, Copy, Edition, Format, Library, Offer, Place, Series, Settings, Status, Work, WorkKind } from './types.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const FORMAT: Record<string, Format> = { hardcover: 'Tapa dura', paperback: 'Tapa blanda', pocket: 'Bolsillo', unknown: 'Sin dato' };
const CONDITION: Record<string, Condition> = { new: 'Nuevo', used: 'Usado' };
const STATUS: Record<string, Status> = { want_to_read: 'Quiero leer', reading: 'Leyendo', read: 'Leído', paused: 'Pausado', abandoned: 'Abandonado' };
const KIND: Record<string, AlertKind> = { any_drop: 'any', percent_drop: 'percent', target_price: 'target' };
const ACQUISITION: Record<string, Acquisition> = { purchase: 'Compra', gift: 'Regalo', other: 'Otro' };
const WORK: Record<string, WorkKind> = { book: 'Libro', manga: 'Manga', comic: 'Cómic' };
const code = <T extends string>(map: Record<string, T>, value: T) => Object.keys(map).find(k => map[k] === value)!;

const PAGE = 1000;
/** Lee una tabla completa por tramos: Supabase entrega como máximo mil filas por consulta. */
async function all(table: string, ...order: string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    let query = db().from(table).select('*');
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}
const group = (rows: Row[], key: string) => Map.groupBy(rows, r => r[key] as string);
/** Tabla de una migración que quizás aún no se ejecuta. Otros errores sí se informan. */
const recent = (error: { code?: string }): Row[] => { if (error.code === 'PGRST205' || error.code === '42P01') return []; throw error; };
const day = (iso: string) => inChile(iso).slice(0, 10);

export async function loadLibrary(): Promise<Library> {
  const [books, authors, bookAuthors, genres, bookGenres, editions, stores, offers, history, wishlist, alerts, notices, copies, purchases,
    readings, advances, collections, collectionBooks, profiles, settings, goals, budgets, syncs, series] = await Promise.all([
    all('books', 'created_at', 'id'), all('authors', 'id'), all('book_authors', 'book_id', 'position', 'author_id'), all('genres', 'id'), all('book_genres', 'book_id', 'genre_id'),
    all('editions', 'created_at', 'id'), all('stores', 'name'), all('offers', 'id'), all('price_history', 'observed_at', 'id'), all('wishlist', 'added_at', 'id'),
    all('price_alerts', 'created_at', 'id'), all('notifications', 'created_at', 'id'), all('library', 'acquired_on', 'id'), all('purchases', 'id'),
    all('reading_progress', 'created_at', 'id'), all('reading_history', 'created_at', 'id'), all('collections', 'name'), all('collection_books', 'collection_id', 'book_id'),
    all('profiles', 'user_id'), all('settings', 'user_id'), all('reading_goals', 'year'), all('budgets', 'month'), all('last_syncs', 'store_id').catch(() => []), all('series', 'title', 'id').catch(recent),
  ]);
  const names = (links: Row[], people: Row[], key: string) => {
    const byId = new Map(people.map(p => [p.id, p.name as string])), byBook = group(links, 'book_id');
    return (id: string) => (byBook.get(id) ?? []).map(l => byId.get(l[key])).join(', ');
  };
  const author = names(bookAuthors, authors, 'author_id'), genre = names(bookGenres, genres, 'genre_id');
  const prices = group(history, 'offer_id'), sale = new Map(purchases.map(p => [p.library_id, p])), wished = new Map(wishlist.map(w => [w.id, w.book_id]));
  const seriesTitle = new Map(series.map(x => [x.id, x.title as string]));
  const s = settings[0], goal = goals.findLast(g => String(g.year) <= TODAY.slice(0, 4)), budget = budgets.findLast(b => b.month <= TODAY);
  return {
    works: books.map(b => ({ id: b.id, kind: WORK[b.kind ?? 'book'], series: seriesTitle.get(b.series_id) ?? '', volume: b.volume ?? null, title: b.title, author: author(b.id) || 'Autor sin dato', genre: genre(b.id) || 'Sin género', synopsis: b.synopsis ?? '' })),
    series: series.map(x => ({ id: x.id, title: x.title, kind: WORK[x.kind], total: x.total_volumes })),
    editions: editions.map(e => ({ id: e.id, workId: e.book_id, isbn: e.isbn13, publisher: e.publisher ?? '', year: e.published_year, pages: e.page_count ?? 0, format: FORMAT[e.format], coverUrl: e.cover_url, source: e.source })),
    stores: stores.map(x => ({ id: x.id, slug: x.slug, name: x.name, url: x.website, mode: x.mode })),
    offers: offers.map(o => ({
      id: o.id, editionId: o.edition_id, storeId: o.store_id, condition: CONDITION[o.condition], listPrice: o.list_price_clp, shipping: o.shipping_clp,
      inStock: o.in_stock, checkedAt: inChile(o.checked_at), url: o.url,
      history: (prices.get(o.id) ?? []).map(h => ({ date: day(h.observed_at), price: h.price_clp })).filter((h, i, a) => !i || h.price !== a[i - 1].price),
    })),
    wishlist: wishlist.map(w => ({ workId: w.book_id, addedAt: day(w.added_at) })).reverse(),
    alerts: alerts.map(a => ({ id: a.id, workId: wished.get(a.wishlist_id), kind: KIND[a.kind], condition: CONDITION[a.condition], value: a.target_clp ?? (a.percent === null ? null : Number(a.percent)), reference: a.reference_clp, enabled: a.enabled })),
    notices: notices.map(n => ({ id: n.id, workId: n.book_id, offerId: n.offer_id, kind: KIND[n.kind], before: n.old_price_clp, after: n.new_price_clp, date: day(n.created_at), read: n.read_at !== null })).reverse(),
    copies: copies.map(c => { const p = sale.get(c.id); return { id: c.id, editionId: c.edition_id, acquisition: ACQUISITION[c.acquisition], condition: CONDITION[c.condition], storeId: p?.store_id ?? null, price: p?.price_clp ?? null, shipping: p?.shipping_clp ?? null, date: c.acquired_on }; }).reverse(),
    readings: readings.map(r => ({ id: r.id, workId: r.book_id, editionId: r.edition_id, status: STATUS[r.status], page: r.current_page, start: r.started_on, end: r.finished_on })),
    advances: advances.map(a => ({ id: a.id, readingId: a.reading_id, date: a.read_on, from: a.from_page, to: a.to_page })),
    collections: collections.map(c => ({ id: c.id, name: c.name, workIds: collectionBooks.filter(x => x.collection_id === c.id).map(x => x.book_id) })),
    syncs: syncs.map(x => ({ storeId: x.store_id, at: inChile(x.finished_at), updated: x.offers_updated, error: x.error })),
    settings: {
      name: profiles[0]?.name ?? '', comuna: s?.comuna ?? '', theme: s?.theme ?? 'dark', hidden: s?.hidden_sections ?? [], autoAlert: s?.auto_alert ?? true, onboarded: Boolean(s?.onboarded_at),
      goalBooks: goal?.books ?? 12, goalPages: goal?.pages ?? 3000, budget: budget?.amount_clp ?? 0,
    },
  };
}

/** Convierte un error de Supabase en excepción. */
async function ok(request: PromiseLike<{ error: { message: string; code?: string } | null }>) {
  const { error } = await request;
  if (error) throw error;
}
const list = (text: string) => text.split(',').map(x => x.trim());
const genres = (w: { genre: string }) => w.genre === 'Sin género' ? [] : list(w.genre);
const editionArgs = (e: Edition) => ({ p_isbn: e.isbn, p_publisher: e.publisher, p_year: e.year, p_pages: e.pages || null, p_format: code(FORMAT, e.format), p_cover: e.coverUrl });
const workArgs = (w: Work) => ({ p_title: w.title, p_authors: list(w.author), p_genres: genres(w), p_synopsis: w.synopsis });
const placeArgs = (p: Place) => ({ p_kind: code(WORK, p.kind), p_series: p.series || null, p_volume: p.volume });
/** Un libro suelto se guarda igual que siempre, sin necesitar la migración de series. */
const loose = (p: Place) => p.kind === 'Libro' && !p.series;
const rpc = (name: string, args: Row) => ok(db().rpc(name, args));

/** Mismos nombres y argumentos que las acciones de demostración. */
export const api = {
  addWish: (_: Library, workId: string) => rpc('add_to_wishlist', { p_book: workId }),
  removeWish: (_: Library, workId: string) => ok(db().from('wishlist').delete().eq('book_id', workId)),
  saveCopy(_: Library, c: Omit<Copy, 'id'> & { id?: string }) {
    const base = { p_edition: c.editionId, p_condition: code(CONDITION, c.condition), p_date: c.date, p_store: c.storeId, p_price: c.price, p_shipping: c.shipping };
    if (c.id) return rpc('update_copy', { ...base, p_id: c.id, p_acquisition: code(ACQUISITION, c.acquisition) });
    if (c.acquisition === 'Compra') return rpc('register_purchase', base);
    return ok(db().from('library').insert({ edition_id: c.editionId, acquisition: code(ACQUISITION, c.acquisition), condition: base.p_condition, acquired_on: c.date }));
  },
  removeCopy: (_: Library, id: string) => ok(db().from('library').delete().eq('id', id)),
  setReading(l: Library, workId: string, change: { status?: Status; page?: number }) {
    const old = readingOf(l, workId), open = old && old.status !== 'Leído' ? old : undefined;
    const edition = open?.editionId ?? copiesOf(l, workId)[0]?.editionId ?? old?.editionId ?? editionsOf(l, workId)[0].id;
    return rpc('save_progress', { p_edition: edition, p_page: change.page ?? open?.page ?? 0, p_status: code(STATUS, change.status ?? 'Leyendo') });
  },
  async saveAlert(_: Library, rule: Omit<AlertRule, 'id' | 'enabled'>) {
    const { data, error } = await db().from('wishlist').select('id').eq('book_id', rule.workId).single();
    if (error) throw error;
    await ok(db().from('price_alerts').upsert({
      wishlist_id: data.id, kind: code(KIND, rule.kind), condition: code(CONDITION, rule.condition), enabled: true,
      percent: rule.kind === 'percent' ? rule.value : null, target_clp: rule.kind === 'target' ? rule.value : null, reference_clp: rule.reference,
    }, { onConflict: 'wishlist_id,kind,condition' }));
  },
  toggleAlert: (l: Library, id: string) => ok(db().from('price_alerts').update({ enabled: !l.alerts.find(a => a.id === id)!.enabled }).eq('id', id)),
  removeAlert: (_: Library, id: string) => ok(db().from('price_alerts').delete().eq('id', id)),
  readNotice(_: Library, id?: string) {
    const query = db().from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
    return ok(id ? query.eq('id', id) : query);
  },
  async saveSettings(l: Library, change: Partial<Settings>) {
    const s = { ...l.settings, ...change };
    if (change.hidden) return ok(db().from('settings').update({ hidden_sections: change.hidden }).not('user_id', 'is', null));
    return rpc('save_setup', { p_name: s.name, p_comuna: s.comuna, p_theme: s.theme, p_auto_alert: s.autoAlert, p_books: s.goalBooks, p_pages: s.goalPages, p_budget: s.budget });
  },
  addWork(_: Library, w: Work, e: Edition, wish = true) {
    const args = { ...workArgs(w), p_wishlist: wish, ...editionArgs(e), p_source: e.source ?? 'manual' };
    return loose(w) ? rpc('create_book', args) : rpc('add_work', { ...args, ...placeArgs(w) });
  },
  saveWork: (l: Library, w: Work) => loose(w) && loose(workById(l, w.id)) ? rpc('update_book', { p_id: w.id, ...workArgs(w) }) : rpc('save_work', { p_id: w.id, ...workArgs(w), ...placeArgs(w) }),
  addVolumes: (_: Library, b: Batch) => rpc('add_volumes', {
    p_series: b.series, p_kind: code(WORK, b.kind), p_from: b.from, p_to: b.to, p_total: b.total, p_authors: list(b.author), p_genres: genres(b), p_publisher: b.publisher, p_format: code(FORMAT, b.format),
    p_pages: b.pages || null, p_place: b.place, p_condition: code(CONDITION, b.condition), p_date: b.date,
  }),
  saveSeries: (_: Library, s: Series) => rpc('edit_series', { p_id: s.id, p_title: s.title, p_kind: code(WORK, s.kind), p_total: s.total }),
  removeWork: (_: Library, id: string) => rpc('delete_book', { p_id: id }),
  saveEdition: (_: Library, e: Edition) => rpc('save_edition', { p_id: e.id || null, p_book: e.workId, ...editionArgs(e), p_source: e.source ?? 'manual' }),
  removeEdition: (_: Library, id: string) => ok(db().from('editions').delete().eq('id', id)),
  saveOffer(_: Library, o: Omit<Offer, 'history' | 'checkedAt'>, price: number) {
    const row = { edition_id: o.editionId, store_id: o.storeId, condition: code(CONDITION, o.condition), url: o.url, price_clp: price, list_price_clp: o.listPrice, shipping_clp: o.shipping, in_stock: o.inStock, checked_at: new Date().toISOString() };
    return ok(o.id ? db().from('offers').update(row).eq('id', o.id) : db().from('offers').upsert(row, { onConflict: 'edition_id,store_id,condition,url' }));
  },
  removeOffer: (_: Library, id: string) => ok(db().from('offers').delete().eq('id', id)),
  addCollection: (_: Library, name: string) => ok(db().from('collections').insert({ name })),
  toggleInCollection(l: Library, collectionId: string, workId: string) {
    const table = db().from('collection_books');
    return ok(l.collections.find(c => c.id === collectionId)!.workIds.includes(workId)
      ? table.delete().eq('collection_id', collectionId).eq('book_id', workId) : table.insert({ collection_id: collectionId, book_id: workId }));
  },
};
export type Actions = typeof api;

/** Guarda en una sola operación lo que preparó `review`: o entra todo, o nada. */
export async function importPlan(plan: Plan): Promise<void> {
  const started = new Set<number>();
  // Sin la migración de series, la base ignoraría el tipo y el tomo sin avisar.
  if (plan.books.some(b => !b.id && !loose(b))) await ok(db().from('series').select('id').limit(1));
  return rpc('import_library', { p: {
    books: plan.books.map(b => ({ id: b.id, wish: b.wish, collections: b.collections, alerts: b.alerts && b.alerts.map(a => ({
      kind: code(KIND, a.kind), condition: code(CONDITION, a.condition), percent: a.kind === 'percent' ? a.value : null, target: a.kind === 'target' ? a.value : null, reference: a.reference, enabled: a.enabled,
    })) })),
    editions: plan.editions.map(e => {
      const b = plan.books[e.book], first = !b.id && !started.has(e.book);
      started.add(e.book);
      return { id: e.id, book: e.book, isbn: e.isbn, publisher: e.publisher, year: e.year, pages: e.pages || null, format: code(FORMAT, e.format), cover: e.coverUrl, work: first ? { title: b.title, authors: b.authors, genres: b.genres, synopsis: b.synopsis, kind: code(WORK, b.kind), series: b.series || null, volume: b.volume, total: b.seriesTotal } : null };
    }),
    copies: plan.copies.map(c => ({ edition: c.edition, acquisition: code(ACQUISITION, c.acquisition), condition: code(CONDITION, c.condition), date: c.date, store: c.storeId, price: c.price, shipping: c.shipping })),
    readings: plan.readings.map(r => ({ ...r, status: code(STATUS, r.status) })),
    offers: plan.offers.map(o => ({ edition: o.edition, store: o.storeId, condition: code(CONDITION, o.condition), url: o.url, price: o.price, list: o.listPrice, shipping: o.shipping, stock: o.inStock, checked: o.checkedAt, history: o.history })),
  } });
}
