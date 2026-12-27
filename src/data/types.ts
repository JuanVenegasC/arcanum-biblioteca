export type Format = 'Tapa dura' | 'Tapa blanda' | 'Bolsillo' | 'Sin dato';
export type Condition = 'Nuevo' | 'Usado';
export type Status = 'Quiero leer' | 'Leyendo' | 'Leído' | 'Pausado' | 'Abandonado';
export type AlertKind = 'any' | 'percent' | 'target';
export type Acquisition = 'Compra' | 'Regalo' | 'Otro';

export type WorkKind = 'Libro' | 'Manga' | 'Cómic';

/** Lugar en una serie. `series` es su nombre, vacío si no pertenece a ninguna. */
export interface Place { kind: WorkKind; series: string; volume: number | null }
/** Obra literaria o tomo de una serie. Sus ediciones, ofertas y ejemplares se guardan aparte. */
export interface Work extends Place { id: string; title: string; author: string; genre: string; synopsis: string }
/** Se reconoce por su tipo y su nombre. Existe mientras tenga al menos un tomo. */
export interface Series { id: string; title: string; kind: WorkKind; /** null: no se sabe cuántos tomos tiene. */ total: number | null }
/** Varios tomos que se registran a la vez. */
export interface Batch extends Omit<Place, 'volume'> {
  from: number; to: number; total: number | null; author: string; genre: string; publisher: string; format: Format; pages: number;
  place: 'wishlist' | 'library' | 'none'; condition: Condition; date: string;
}
export interface Edition {
  id: string; workId: string; isbn: string | null; publisher: string; year: number | null;
  pages: number; format: Format; coverUrl: string | null;
  /** De dónde salió la ficha. */
  source?: string;
}
/** automatic: por ISBN. semi_automatic: desde un enlace guardado. manual: a mano. */
export interface Store { id: string; slug: string; name: string; url: string | null; mode: 'automatic' | 'semi_automatic' | 'manual' }
/** Última consulta a una tienda. */
export interface Sync { storeId: string; at: string; updated: number; error: string | null }
export interface PricePoint { date: string; price: number }
export interface Offer {
  id: string; editionId: string; storeId: string; condition: Condition;
  listPrice: number | null;
  /** Solo cambios de precio, del más antiguo al más reciente. */
  history: PricePoint[];
  /** null = despacho desconocido. Nunca equivale a gratis. */
  shipping: number | null;
  /** null = desconocido. */
  inStock: boolean | null; checkedAt: string;
  /** Ficha del producto. null en la demostración. */
  url: string | null;
}
export interface WishItem { workId: string; addedAt: string }
export interface AlertRule {
  id: string; workId: string; kind: AlertKind; condition: Condition;
  value: number | null; reference: number | null; enabled: boolean;
}
export interface Notice {
  id: string; workId: string; offerId: string; kind: AlertKind;
  /** null = no tenía precio antes. */
  before: number | null; after: number; date: string; read: boolean;
}
export interface Copy {
  id: string; editionId: string; acquisition: Acquisition; condition: Condition;
  storeId: string | null; price: number | null; shipping: number | null; date: string;
}
export interface Reading {
  id: string; workId: string; editionId: string; status: Status; page: number;
  start: string | null; end: string | null;
}
/** Un avance. Las páginas de un período son la suma de (to - from). */
export interface Advance { id: string; readingId: string; date: string; from: number; to: number }
export interface Collection { id: string; name: string; workIds: string[] }
export interface Settings {
  name: string; goalBooks: number; goalPages: number; budget: number; comuna: string; hidden: string[];
  theme: 'dark' | 'light'; autoAlert: boolean; onboarded: boolean;
}
export interface Library {
  works: Work[]; series: Series[]; editions: Edition[]; stores: Store[]; offers: Offer[]; wishlist: WishItem[];
  alerts: AlertRule[]; notices: Notice[]; copies: Copy[]; readings: Reading[]; advances: Advance[];
  collections: Collection[]; syncs: Sync[]; settings: Settings;
}
