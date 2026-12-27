import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as calc from '../src/lib/calc.ts';
import * as act from '../src/data/actions.ts';
import { demo } from '../src/data/demo.ts';

const offer = (price, x = {}) => ({ id: 'x' + price, editionId: 'e', storeId: 's', condition: 'Nuevo', listPrice: null, shipping: 0, inStock: true, checkedAt: '', history: [{ date: '2026-01-01', price }], ...x });

test('el mejor precio excluye agotados y no mezcla usados', () => {
  const list = [offer(100, { inStock: false }), offer(200, { condition: 'Usado' }), offer(300), offer(400)];
  assert.equal(calc.priceOf(calc.bestOffer(list, 'Nuevo')), 300);
  assert.equal(calc.priceOf(calc.bestOffer(list, 'Usado')), 200);
});
test('un despacho desconocido no participa en el mejor total', () => {
  const list = [offer(100, { shipping: null }), offer(300, { shipping: 50 })];
  assert.equal(calc.priceOf(calc.bestOffer(list, 'Nuevo')), 100);
  assert.equal(calc.totalOf(calc.bestTotal(list, 'Nuevo')), 350);
  assert.equal(calc.totalOf(list[0]), null);
});
test('las alertas se activan al cruzar su límite y una sola vez', () => {
  const r = (kind, value = null, reference = null) => ({ id: 'a', workId: 'w', kind, condition: 'Nuevo', value, reference, enabled: true });
  assert.equal(calc.alertFires(r('any'), 100, 99), true);
  assert.equal(calc.alertFires(r('any'), 100, 100), false);
  assert.equal(calc.alertFires(r('percent', 10, 100), 95, 90), true);
  assert.equal(calc.alertFires(r('percent', 10, 100), 90, 89), false);
  assert.equal(calc.alertFires(r('target', 80), 81, 80), true);
  assert.equal(calc.alertFires(r('target', 80), 80, 70), false);
  assert.equal(calc.alertFires({ ...r('any'), enabled: false }, 100, 50), false);
});
test('la serie diaria toma el menor precio vigente', () => {
  const list = [offer(300, { history: [{ date: '2026-01-01', price: 300 }, { date: '2026-01-03', price: 100 }] }), offer(200)];
  assert.deepEqual(calc.bestSeries(list, 'Nuevo', '2026-01-04', 2).map(p => p.price), [200, 100, 100]);
});
test('las páginas de cada año se cuentan una vez aunque el libro cruce de año', () => {
  assert.equal(calc.pagesIn(demo.advances, '2025') + calc.pagesIn(demo.advances, '2026'), 288 + 164 + 128 + 119 + 192 + 200);
});
test('los avances de la demostración coinciden con cada lectura', () => {
  for (const r of demo.readings) assert.equal(demo.advances.filter(a => a.readingId === r.id).reduce((s, a) => s + a.to - a.from, 0), r.page);
});
test('corregir una página hacia atrás descuenta la diferencia', () => {
  const before = calc.pagesIn(demo.advances, '2026');
  const l = act.setReading(act.setReading(demo, '1984', { page: 250 }), '1984', { page: 200 });
  assert.equal(calc.pagesIn(l.advances, '2026') - before, 8);
});
test('la página se limita al rango del libro', () => {
  assert.equal(act.readingOf(act.setReading(demo, '1984', { page: 9999 }), '1984').page, 336);
  assert.equal(act.readingOf(act.setReading(demo, '1984', { page: -5 }), '1984').page, 0);
});
test('una compra sale de wishlist, detiene alertas y conserva la lectura', () => {
  const l = act.saveCopy(demo, { editionId: 'ext-deb', acquisition: 'Compra', condition: 'Nuevo', storeId: 'buscalibre', price: 9490, shipping: 2990, date: '2026-12-26' });
  assert.ok(!l.wishlist.some(w => w.workId === 'extranjero'));
  assert.ok(!l.alerts.some(a => a.workId === 'extranjero'));
  assert.equal(act.readingOf(l, 'extranjero').status, 'Leído');
  assert.equal(calc.spentIn(l.copies, '2026-12') - calc.spentIn(demo.copies, '2026-12'), 12480);
});
test('un regalo no cuenta como gasto', () => {
  assert.equal(calc.spentIn(demo.copies, '2026-09'), 0);
});
test('una relectura conserva la lectura anterior', () => {
  const l = act.setReading(demo, 'metamorfosis', { status: 'Leyendo' });
  assert.equal(l.readings.filter(r => r.workId === 'metamorfosis').length, 2);
});
test('todos los ISBN de la demostración son válidos', () => {
  for (const e of demo.editions) if (e.isbn) assert.ok(calc.validIsbn13(e.isbn), e.isbn);
});
test('la baja mostrada compara el mejor precio entre tiendas, igual que las alertas', () => {
  const c = calc.bestChange(act.offersOf(demo, 'crimen'), 'Nuevo', '2026-12-26');
  assert.deepEqual(c, { before: 23990, after: 22990, date: '2026-12-24' });
});
test('simular una actualización avisa una sola vez y guarda el historial', () => {
  const l = act.simulateRefresh(demo, 'crimen');
  assert.equal(l.notices.length, demo.notices.length + 1);
  assert.equal(l.offers[0].history.length, demo.offers[0].history.length + 1);
});
