import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as act from '../src/data/actions.ts';
import { demo } from '../src/data/demo.ts';
import { groupBooks, guessPlace, kindOf, relatedBook, sameBook, searchTerms, splitTitle } from '../src/lib/catalog.ts';
import { parseCsv, review, toTables } from '../src/lib/transfer.ts';

const b = (title, extra = {}) => ({ title, author: '', ...extra }), manga = (title, extra = {}) => b(title, { kind: 'Manga', ...extra });
const batch = { series: 'Death Note', kind: 'Manga', from: 1, to: 6, total: 13, author: 'Tsugumi Ohba', genre: 'Suspenso', publisher: 'Norma', format: 'Tapa blanda', pages: 200, place: 'library', condition: 'Nuevo', date: '2026-01-02' };

test('reconoce el número de tomo en las formas que usan las tiendas', () => {
  for (const [title, name, volume] of [['One Piece (vol. 2)', 'One Piece', 2], ['BATMAN N 17 : EUROPA', 'BATMAN', 17], ['Berserk 3', 'Berserk', 3], ['One Piece nº 05', 'One Piece', 5], ['Akira #3', 'Akira', 3], ['Berserk: Maximum 2', 'Berserk: Maximum', 2],
    ['Tomo 1: Berserk', 'Berserk', 1], ['1984', '1984', null], ['Los 7 maridos', 'Los 7 maridos', null], ['El imperio final (Nacidos de la bruma 1)', 'El imperio final', null]])
    assert.deepEqual([splitTitle(title).name, splitTitle(title).volume], [name, volume], title);
});
test('nunca junta tomos distintos ni ediciones de otra serie', () => {
  assert.ok(sameBook(manga('One Piece 2'), b('ONE PIECE (VOL. 02)')));
  for (const [x, y] of [['One Piece (vol. 1)', 'One Piece (vol. 2)'], ['Berserk: Maximum 1', 'Berserk: Maximum 2'], ['Berserk 2', 'Berserk: Maximum 2'], ['Berserk 2', 'Berserk'], ['Batman: Año uno', 'Batman: La broma asesina']]) {
    assert.ok(!sameBook(b(x), b(y)), x + ' / ' + y);
    assert.ok(!relatedBook(manga(x), b(y)), x + ' / ' + y);
  }
  assert.ok(!sameBook(manga('Batman'), b('Batman: Año uno')));
  assert.ok(!sameBook(manga('Watchmen'), b('Watchmen', { kind: 'Libro' })));
  assert.equal(groupBooks(['One Piece (vol. 1)', 'One Piece (vol. 2)'].map(t => ({ ...b(t), editions: [], works: [] }))).length, 2);
  // Un tomo llamado igual que su serie usa el número de su ficha.
  const two = manga('Death Note', { series: 'Death Note', volume: 2 });
  assert.ok(sameBook(two, b('Death Note 2')) && !sameBook(two, b('Death Note 1')) && !sameBook(two, { ...two, volume: 3 }));
});
test('los libros con subtítulo o saga se siguen reconociendo', () => {
  assert.ok(sameBook(b('Sapiens'), b('Sapiens: De animales a dioses')) && sameBook(b('Fahrenheit 451'), b('FAHRENHEIT 451')));
  assert.ok(sameBook(b('El imperio final (Nacidos de la bruma 1)'), b('El imperio final')));
});
test('busca el tomo por separado y propone serie y tipo', () => {
  assert.deepEqual(searchTerms(manga('One Piece 2')), { title: 'One Piece', volume: 2 });
  assert.deepEqual(searchTerms(manga('Batman: Año uno')), { title: 'Batman Año uno', volume: null });
  assert.deepEqual(searchTerms(b('Fahrenheit 451')), { title: 'Fahrenheit 451', volume: null });
  assert.deepEqual(searchTerms(b('Sapiens: De animales a dioses')), { title: 'Sapiens', volume: null });
  assert.deepEqual([kindOf('Cómic y Novelas Gráficas'), kindOf('Manga'), kindOf('Cocina económica'), kindOf()], ['Cómic', 'Manga', 'Libro', 'Libro']);
  assert.deepEqual(guessPlace(b('BATMAN N 17 : EUROPA', { genre: 'Cómic' }), []), { kind: 'Cómic', series: 'BATMAN', volume: 17 });
  assert.deepEqual(guessPlace(b('Death note 6', { genre: '' }), demo.series), { kind: 'Manga', series: 'Death Note', volume: 6 });
  assert.deepEqual(guessPlace(b('Fahrenheit 451', { genre: 'Novela' }), demo.series), { kind: 'Libro', series: '', volume: null });
});
test('agregar tomos no repite los que ya están', () => {
  const l = act.addVolumes(demo, batch), [s] = l.series, works = act.volumesOf(l, s);
  assert.deepEqual([l.series.length, s.total, works.map(w => w.volume)], [1, 13, [1, 2, 3, 4, 5, 6]]);
  assert.equal(l.copies.length, demo.copies.length + 3);
  assert.ok(!l.wishlist.some(w => w.workId === 'death-note-4'), 'al tenerlo sale de la wishlist');
  assert.deepEqual(act.unlisted(s, works), [7, 8, 9, 10, 11, 12, 13]);
  assert.throws(() => act.addVolumes(demo, { ...batch, from: 9 }), { code: 'P0001' });
});
test('una serie cambia de nombre con sus tomos y desaparece con el último', () => {
  const [s] = demo.series, l = act.saveSeries(demo, { ...s, title: 'Cuaderno' });
  assert.deepEqual(act.volumesOf(l, l.series[0]).map(w => w.title)[4], 'Cuaderno 5');
  assert.throws(() => act.saveWork(demo, { ...act.workById(demo, 'death-note-1'), volume: 2 }), { code: 'P0001' });
  let next = demo;
  for (const w of act.volumesOf(demo, s)) next = act.saveWork(next, { ...w, series: '', volume: 5 });
  assert.deepEqual([next.series, next.works.some(w => w.volume !== null)], [[], false]);
});
test('los tomos leídos se cuentan aparte de los libros', () => {
  assert.deepEqual([act.finished(demo, '2026').length, act.finished(demo, '2026', true).length], [2, 1]);
});
test('el respaldo conserva tipo, serie y tomo', () => {
  const empty = { ...demo, works: [], series: [], editions: [], offers: [], wishlist: [], alerts: [], copies: [], readings: [], advances: [], collections: [] };
  const place = w => [w.title, w.kind, w.series, w.volume].join('|'), { plan, issues } = review(toTables(demo), empty, '2026-12-27');
  assert.deepEqual([issues, plan.books.map(place), plan.books.at(-1).seriesTotal], [[], demo.works.map(place), 12]);
  const read = text => review({ Libros: parseCsv(text) }, demo, '2026-12-27');
  const r = read('Título;Tipo;Serie;Tomo\nOtro nombre;manga;death note;3\nSuelto;Manga;;4\nMal;Cómic;X;tres\nDeath Note 1;Libro;;');
  assert.deepEqual(r.plan.books.map(x => [x.id, x.kind, x.series, x.volume]), [[null, 'Manga', 'death note', null], [null, 'Manga', '', null], [null, 'Cómic', 'X', null], [null, 'Libro', '', null]]);
  assert.equal(r.issues.length, 3);
});
test('las ediciones 3 en 1 no se confunden con el tomo normal', () => {
  assert.ok(!sameBook(manga('One Piece 12'), b('One Piece 12 (3 en 1)')) && !sameBook(manga('Naruto 12'), b('Naruto 12 (Edición 3 en 1)')));
  assert.ok(sameBook(manga('Berserk 6'), b('Berserk #6 (Mx)')) && sameBook(manga('One Piece 2'), b('One Piece - #2')) && sameBook(manga('Berserk 41'), b('Berserk Vol. 41')));
});
