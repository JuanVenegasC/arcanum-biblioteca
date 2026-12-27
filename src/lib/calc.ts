/** Cálculos puros, sin interfaz. Se prueban en tests/calc.test.mjs. */
import type { Advance, AlertRule, Condition, Copy, Offer } from '../data/types.ts';

export const priceOf = (o: Offer) => o.history[o.history.length - 1].price;
export const previousPrice = (o: Offer) => o.history.length > 1 ? o.history[o.history.length - 2].price : null;
export const totalOf = (o: Offer) => o.shipping === null ? null : priceOf(o) + o.shipping;
export const percent = (page: number, pages: number) => pages > 0 ? Math.min(100, Math.round(page / pages * 100)) : 0;

/** Mejor precio del libro. Excluye agotados y nunca mezcla nuevo con usado. */
export function bestOffer(offers: Offer[], condition: Condition): Offer | undefined {
  return offers.filter(o => o.condition === condition && o.inStock !== false).sort((a, b) => priceOf(a) - priceOf(b))[0];
}
/** Mejor total. Solo participan las ofertas con despacho conocido. */
export function bestTotal(offers: Offer[], condition: Condition): Offer | undefined {
  return offers.filter(o => o.condition === condition && o.inStock !== false && totalOf(o) !== null)
    .sort((a, b) => totalOf(a)! - totalOf(b)!)[0];
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const priceAt = (o: Offer, date: string) => o.history.findLast(p => p.date <= date)?.price ?? null;

/** Menor precio diario entre las ofertas disponibles. days = null: historial completo. */
export function bestSeries(offers: Offer[], condition: Condition, today: string, days: number | null) {
  const valid = offers.filter(o => o.condition === condition && o.inStock !== false);
  if (!valid.length) return [];
  const first = valid.map(o => o.history[0].date).sort()[0];
  const wanted = days === null ? first : addDays(today, -days);
  const out: { date: string; price: number }[] = [];
  for (let d = wanted > first ? wanted : first; d <= today; d = addDays(d, 1)) {
    const prices = valid.map(o => priceAt(o, d)).filter(p => p !== null);
    if (prices.length) out.push({ date: d, price: Math.min(...prices) });
  }
  return out;
}

/** Último cambio del mejor precio entre tiendas. Es el mismo criterio que usan las alertas. */
export function bestChange(offers: Offer[], condition: Condition, today: string) {
  const s = bestSeries(offers, condition, today, null);
  for (let i = s.length - 1; i > 0; i--) if (s[i].price !== s[i - 1].price) return { before: s[i - 1].price, after: s[i].price, date: s[i].date };
  return null;
}

/** period es un prefijo de fecha: "2026" o "2026-12". */
export const pagesIn = (advances: Advance[], period: string) =>
  advances.filter(a => a.date.startsWith(period)).reduce((s, a) => s + a.to - a.from, 0);

export const paid = (c: Copy) => (c.price ?? 0) + (c.shipping ?? 0);
export const spentIn = (copies: Copy[], period: string) =>
  copies.filter(c => c.acquisition === 'Compra' && c.date.startsWith(period)).reduce((s, c) => s + paid(c), 0);

/** Decide si una regla se activa al pasar de un mejor precio a otro. */
export function alertFires(rule: AlertRule, before: number, after: number): boolean {
  if (!rule.enabled || after >= before) return false;
  if (rule.kind === 'any') return true;
  if (rule.value === null) return false;
  if (rule.kind === 'target') return before > rule.value && after <= rule.value;
  if (rule.reference === null) return false;
  const limit = rule.reference * (1 - rule.value / 100);
  return before > limit && after <= limit;
}

export function validIsbn13(value: string): boolean {
  if (!/^97[89]\d{10}$/.test(value)) return false;
  return [...value].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}
