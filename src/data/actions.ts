/** Cambios sobre los datos. Cada función recibe el estado y devuelve uno nuevo; en la fase 2 pasan a Supabase. */
import { alertFires, bestOffer, percent, priceOf } from '../lib/calc.ts';
import { TODAY } from '../lib/env.ts';
import type { AlertRule, Batch, Collection, Copy, Edition, Library, Offer, Place, Series, Settings, Status, Work } from './types.ts';

const id = () => crypto.randomUUID();
export const editionsOf = (l: Library, workId: string) => l.editions.filter(e => e.workId === workId);
export const offersOf = (l: Library, workId: string) => {
  const ids = new Set(editionsOf(l, workId).map(e => e.id));
  return l.offers.filter(o => ids.has(o.editionId));
};
export const editionById = (l: Library, editionId: string) => l.editions.find(e => e.id === editionId)!;
export const workById = (l: Library, workId: string) => l.works.find(w => w.id === workId)!;
export const readingOf = (l: Library, workId: string) => l.readings.findLast(r => r.workId === workId);
export const copiesOf = (l: Library, workId: string) => l.copies.filter(c => editionById(l, c.editionId).workId === workId);

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const seriesOf = (l: Library, p: Place) => l.series.find(s => s.kind === p.kind && same(s.title, p.series));
/** Tomos registrados, en orden; al final, los que no tienen número. */
export const volumesOf = (l: Library, s: Series) => l.works.filter(w => w.series === s.title && w.kind === s.kind).sort((a, b) => (a.volume ?? Infinity) - (b.volume ?? Infinity) || a.title.localeCompare(b.title, 'es', { numeric: true }));
/** Obras de las que tienes al menos un ejemplar. */
export function ownedWorks(l: Library): Set<string> {
  const editions = new Map(l.editions.map(e => [e.id, e.workId]));
  return new Set(l.copies.map(c => editions.get(c.editionId)!));
}
/** Números de tomo sin registrar, desde el 1 hasta el último conocido. */
export function unlisted(s: Series, volumes: Work[]): number[] {
  const known = new Set(volumes.map(w => w.volume)), last = Math.max(s.total ?? 0, ...volumes.map(w => w.volume ?? 0));
  return Array.from({ length: last }, (_, i) => i + 1).filter(n => !known.has(n));
}
/** Lecturas terminadas en un período. Los mangas y cómics se cuentan aparte de los libros. */
export const finished = (l: Library, period: string, comics = false) => l.readings.filter(r => r.end?.startsWith(period) && (workById(l, r.workId).kind !== 'Libro') === comics);

const fail = (message: string) => Object.assign(new Error(message), { code: 'P0001' });
/** Agrega o corrige una obra, crea su serie si hace falta y quita las que queden vacías. */
function putWork(l: Library, work: Work): Library {
  const old = work.series ? seriesOf(l, work) : undefined, w = { ...work, series: old?.title ?? work.series, volume: work.series ? work.volume : null };
  if (w.volume !== null && l.works.some(x => x.id !== w.id && x.kind === w.kind && x.series === w.series && x.volume === w.volume)) throw fail(`El tomo ${w.volume} ya está en esa serie`);
  const works = l.works.some(x => x.id === w.id) ? l.works.map(x => x.id === w.id ? w : x) : [...l.works, w];
  return tidy({ ...l, works, series: w.series && !old ? [...l.series, { id: id(), title: w.series, kind: w.kind, total: null }] : l.series });
}
const tidy = (l: Library): Library => ({ ...l, series: l.series.filter(s => l.works.some(w => w.series === s.title && w.kind === s.kind)) });

export function addVolumes(l: Library, b: Batch): Library {
  if (b.from > b.to) throw fail('El primer tomo debe ser menor que el último');
  const title = seriesOf(l, { ...b, volume: null })?.title ?? b.series;
  let next = l;
  for (let n = b.from; n <= b.to; n++) {
    let work = next.works.find(w => w.kind === b.kind && w.series === title && w.volume === n);
    if (!work) {
      work = { id: id(), title: `${title} ${n}`, author: b.author, genre: b.genre, synopsis: '', kind: b.kind, series: title, volume: n };
      next = addWork(next, work, { id: id(), workId: work.id, isbn: null, publisher: b.publisher, year: null, pages: b.pages, format: b.format, coverUrl: null }, false);
    }
    if (b.place === 'none' || copiesOf(next, work.id).length) continue;
    next = b.place === 'wishlist' ? addWish(next, work.id)
      : removeWish(saveCopy(next, { editionId: editionsOf(next, work.id)[0].id, acquisition: 'Otro', condition: b.condition, storeId: null, price: null, shipping: null, date: b.date }), work.id);
  }
  return b.total === null ? next : { ...next, series: next.series.map(s => s.title === title && s.kind === b.kind ? { ...s, total: b.total } : s) };
}
export function saveSeries(l: Library, s: Series): Library {
  const old = l.series.find(x => x.id === s.id)!;
  if (l.series.some(x => x.id !== s.id && x.kind === s.kind && same(x.title, s.title))) throw fail('Ya tienes otra serie con ese nombre');
  return {
    ...l, series: l.series.map(x => x.id === s.id ? s : x),
    works: l.works.map(w => w.series !== old.title || w.kind !== old.kind ? w : { ...w, kind: s.kind, series: s.title, title: w.title === `${old.title} ${w.volume}` ? `${s.title} ${w.volume}` : w.title }),
  };
}

export function addWish(l: Library, workId: string): Library {
  if (l.wishlist.some(w => w.workId === workId)) return l;
  const alert: AlertRule = { id: id(), workId, kind: 'any', condition: 'Nuevo', value: null, reference: null, enabled: true };
  return { ...l, wishlist: [{ workId, addedAt: TODAY }, ...l.wishlist], alerts: l.settings.autoAlert ? [...l.alerts, alert] : l.alerts };
}

export const removeWish = (l: Library, workId: string): Library => ({
  ...l, wishlist: l.wishlist.filter(w => w.workId !== workId), alerts: l.alerts.filter(a => a.workId !== workId),
});

/** Añade un ejemplar. Si es una compra, también lo saca de la wishlist y detiene sus alertas. */
export function saveCopy(l: Library, copy: Omit<Copy, 'id'> & { id?: string }): Library {
  if (copy.id) return { ...l, copies: l.copies.map(c => c.id === copy.id ? { ...copy, id: c.id } : c) };
  const next = { ...l, copies: [{ ...copy, id: id() }, ...l.copies] };
  return copy.acquisition === 'Compra' ? removeWish(next, editionById(l, copy.editionId).workId) : next;
}

export const removeCopy = (l: Library, copyId: string): Library => ({ ...l, copies: l.copies.filter(c => c.id !== copyId) });

/** Registra la página actual. Una relectura crea otra lectura y conserva la anterior. */
export function setReading(l: Library, workId: string, change: { status?: Status; page?: number }): Library {
  const old = readingOf(l, workId);
  const reread = old?.status === 'Leído' && change.status !== undefined && change.status !== 'Leído';
  const editionId = old?.editionId ?? copiesOf(l, workId)[0]?.editionId ?? editionsOf(l, workId)[0].id;
  const base = old && !reread ? old : { id: id(), workId, editionId, status: 'Quiero leer' as Status, page: 0, start: null, end: null };
  const pages = editionById(l, base.editionId).pages;
  const status = change.status ?? (base.status === 'Leído' ? 'Leído' : 'Leyendo');
  const page = Math.max(0, Math.min(pages, Math.round(status === 'Leído' ? pages : change.page ?? base.page)));
  const next = {
    ...base, status, page,
    start: base.start ?? (status === 'Quiero leer' ? null : TODAY),
    end: status === 'Leído' ? base.end ?? TODAY : null,
  };
  return {
    ...l,
    readings: old && !reread ? l.readings.map(r => r.id === base.id ? next : r) : [...l.readings, next],
    advances: page === base.page ? l.advances : [...l.advances, { id: id(), readingId: base.id, date: TODAY, from: base.page, to: page }],
  };
}

export function saveAlert(l: Library, rule: Omit<AlertRule, 'id' | 'enabled'>): Library {
  const full = { ...rule, id: id(), enabled: true };
  const rest = l.alerts.filter(a => !(a.workId === rule.workId && a.kind === rule.kind && a.condition === rule.condition));
  return { ...l, alerts: [...rest, full] };
}
export const toggleAlert = (l: Library, alertId: string): Library =>
  ({ ...l, alerts: l.alerts.map(a => a.id === alertId ? { ...a, enabled: !a.enabled } : a) });
export const removeAlert = (l: Library, alertId: string): Library => ({ ...l, alerts: l.alerts.filter(a => a.id !== alertId) });

export const readNotice = (l: Library, noticeId?: string): Library =>
  ({ ...l, notices: l.notices.map(n => !noticeId || n.id === noticeId ? { ...n, read: true } : n) });

export const saveSettings = (l: Library, s: Partial<Settings>): Library => ({ ...l, settings: { ...l.settings, ...s } });

export function addWork(l: Library, work: Work, edition: Edition, wish = true): Library {
  const next = { ...putWork(l, work), editions: [...l.editions, edition] };
  return wish ? addWish(next, work.id) : next;
}
export const saveWork = putWork;
/** Solo para libros sin ejemplares ni avances. */
export const removeWork = (l: Library, workId: string): Library => tidy({
  ...removeWish(l, workId), works: l.works.filter(w => w.id !== workId), editions: l.editions.filter(e => e.workId !== workId), offers: l.offers.filter(o => editionById(l, o.editionId).workId !== workId),
  readings: l.readings.filter(r => r.workId !== workId), notices: l.notices.filter(n => n.workId !== workId), collections: l.collections.map(c => ({ ...c, workIds: c.workIds.filter(w => w !== workId) })),
});
/** Un id vacío crea la edición. */
export const saveEdition = (l: Library, e: Edition): Library => ({ ...l, editions: e.id ? l.editions.map(x => x.id === e.id ? e : x) : [...l.editions, { ...e, id: id() }] });
export const removeEdition = (l: Library, editionId: string): Library => {
  const gone = new Set(l.offers.filter(o => o.editionId === editionId).map(o => o.id));
  return { ...l, editions: l.editions.filter(e => e.id !== editionId), offers: l.offers.filter(o => !gone.has(o.id)), notices: l.notices.filter(n => !gone.has(n.offerId)) };
};
/** Un ejemplar o una lectura dependen de esta edición. */
export const editionInUse = (l: Library, editionId: string) => l.copies.some(c => c.editionId === editionId) || l.readings.some(r => r.editionId === editionId);
export const canRemoveWork = (l: Library, workId: string) => {
  const mine = new Set(l.readings.filter(r => r.workId === workId).map(r => r.id));
  return !copiesOf(l, workId).length && !l.advances.some(a => mine.has(a.readingId));
};

/** Precio anotado a mano. Un id vacío crea la oferta. */
export function saveOffer(l: Library, o: Omit<Offer, 'history' | 'checkedAt'>, price: number): Library {
  const old = l.offers.find(x => x.id === o.id), history = old && priceOf(old) === price ? old.history : [...old?.history ?? [], { date: TODAY, price }];
  const next: Offer = { ...o, id: o.id || id(), history, checkedAt: `${TODAY}T${new Date().toTimeString().slice(0, 5)}` };
  return { ...l, offers: old ? l.offers.map(x => x === old ? next : x) : [...l.offers, next] };
}
export const removeOffer = (l: Library, offerId: string): Library => ({ ...l, offers: l.offers.filter(o => o.id !== offerId), notices: l.notices.filter(n => n.offerId !== offerId) });

export const addCollection = (l: Library, name: string): Library =>
  ({ ...l, collections: [...l.collections, { id: id(), name, workIds: [] } satisfies Collection] });
export const toggleInCollection = (l: Library, collectionId: string, workId: string): Library => ({
  ...l, collections: l.collections.map(c => c.id !== collectionId ? c : {
    ...c, workIds: c.workIds.includes(workId) ? c.workIds.filter(w => w !== workId) : [...c.workIds, workId],
  }),
});

/** Simula una revisión diaria: baja 9 % la mejor oferta nueva de un libro y evalúa sus alertas. */
export function simulateRefresh(l: Library, workId?: string): Library {
  const checkedAt = `${TODAY}T${new Date().toTimeString().slice(0, 5)}`;
  const candidates = l.wishlist.filter(w => !workId || w.workId === workId).filter(w => bestOffer(offersOf(l, w.workId), 'Nuevo'));
  const target = workId ?? candidates[Math.floor(Math.random() * candidates.length)]?.workId;
  const best = target && bestOffer(offersOf(l, target), 'Nuevo');
  if (!best) return { ...l, offers: l.offers.map(o => ({ ...o, checkedAt })) };
  const before = priceOf(best), after = Math.round(before * 0.91 / 10) * 10;
  const fired = l.alerts.filter(a => a.workId === target && a.condition === 'Nuevo' && alertFires(a, before, after));
  return {
    ...l,
    offers: l.offers.map(o => o.id === best.id ? { ...o, checkedAt, history: [...o.history, { date: TODAY, price: after }] } : { ...o, checkedAt }),
    // Un solo aviso por cambio de precio, aunque coincidan varias reglas.
    notices: fired.length ? [{ id: id(), workId: target, offerId: best.id, kind: fired[0].kind, before, after, date: TODAY, read: false }, ...l.notices] : l.notices,
  };
}
export const progressOf = (l: Library, workId: string) => {
  const r = readingOf(l, workId);
  if (!r) return null;
  const pages = editionById(l, r.editionId).pages;
  return { ...r, pages, percent: percent(r.page, pages) };
};
