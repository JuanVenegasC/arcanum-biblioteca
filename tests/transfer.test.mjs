import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demo } from '../src/data/demo.ts';
import { readExcel, writeExcel } from '../src/lib/excel.ts';
import { decode, parseCsv, review, template, toCsv, toTables } from '../src/lib/transfer.ts';

const TODAY = '2026-12-27';
const empty = { ...demo, works: [], editions: [], offers: [], wishlist: [], alerts: [], notices: [], copies: [], readings: [], advances: [], collections: [] };
const csv = (text, lib = empty) => review({ Libros: parseCsv(text) }, lib, TODAY);
const texts = r => r.issues.map(i => `${i.row}: ${i.text}`);

test('el respaldo en Excel conserva todo y volver a importarlo no agrega nada', async () => {
  const tables = await readExcel(await (await writeExcel(toTables(demo))).arrayBuffer());
  assert.deepEqual(Object.keys(tables), ['Libros', 'Avances', 'Precios', 'Historial', 'Alertas']);
  const again = review(tables, demo, TODAY);
  assert.deepEqual([again.total, again.issues], [0, []]);
  const { plan, counts, issues, undated } = review(tables, empty, TODAY);
  assert.deepEqual([issues, undated], [[], 0]);
  assert.deepEqual([counts.books, plan.editions.length, counts.copies, counts.readings, counts.offers, counts.wishes], [demo.works.length, demo.editions.length, demo.copies.length, demo.readings.length, demo.offers.length, demo.wishlist.length]);
  assert.equal(counts.collections, demo.collections.reduce((s, c) => s + c.workIds.length, 0));
  assert.equal(plan.readings.flatMap(r => r.advances).length, demo.advances.length);
  assert.equal(plan.books.flatMap(b => b.alerts ?? []).length, demo.alerts.length);
  assert.deepEqual(plan.offers.map(o => o.history), demo.offers.map(o => o.history));
  assert.deepEqual(plan.editions.map(e => e.isbn).toSorted(), demo.editions.map(e => e.isbn).toSorted());
  assert.deepEqual(plan.copies.map(c => [c.date, c.price, c.storeId].join()).toSorted(), demo.copies.map(c => [c.date, c.price, c.storeId].join()).toSorted());
});
test('el CSV se vuelve a leer igual y no deja fórmulas activas', () => {
  const rows = [['a', 'b'], ['=1+1', 'x;"y"\nz'], ['-5', 'ñ'], [12, null]], out = toCsv(rows);
  assert.ok(out.startsWith('\uFEFFa;b\r\n') && out.includes("'=1+1"));
  assert.deepEqual(parseCsv(out), [['a', 'b'], ["'=1+1", 'x;"y"\nz'], ["'-5", 'ñ'], ['12', '']]);
  const back = csv(toCsv(toTables(demo).Libros), demo);
  assert.deepEqual([back.total, back.issues], [0, []]);
  assert.equal(csv("Título\n'=Uno").plan.books[0].title, '=Uno');
  assert.equal(decode(new Uint8Array([0x41, 0xf1, 0x6f]).buffer), 'Año');
});
test('una lista propia: títulos de columna libres, fechas y precios chilenos', () => {
  const r = csv('Autor,TITULO,isbn,Paginas,Lo tengo,Tienda,Precio,Fecha de compra,Estado,Fin\n'
    + 'Ernesto Sabato,El túnel,84-376-0856-2,158,compra,feria chilena del libro,"$14.990",5/3/2026,Leído,2026-04-01\nJulio Cortázar,Rayuela,,,sí,,,,,\n,Rayuela,,,,,,,,\n');
  assert.deepEqual(r.issues, []);
  assert.deepEqual([r.counts.books, r.counts.copies, r.counts.readings, r.undated], [2, 2, 1, 1]);
  assert.equal(r.plan.editions[0].isbn, '9788437608563');
  assert.deepEqual(r.plan.copies.map(c => [c.acquisition, c.date, c.price, c.storeId]), [['Compra', '2026-03-05', 14990, 'feria'], ['Otro', TODAY, null, null]]);
  assert.deepEqual(r.plan.readings[0].advances, [{ date: '2026-04-01', from: 0, to: 158 }]);
});
test('la exportación de Goodreads', () => {
  const r = csv('Book Id,Title,Author,ISBN,ISBN13,My Rating,Publisher,Binding,Number of Pages,Year Published,Date Read,Date Added,Exclusive Shelf\n'
    + '1,"Dune (Dune, #1)",Frank Herbert,"=""8497596824""","=""9788497596824""",5,Debolsillo,Mass Market Paperback,784,2003,2026/02/10,2025/01/02,read\n2,Solaris,Stanisław Lem,"=""""","=""""",0,,Paperback,,,,2025/06/07,to-read\n3,Ubik,Philip K. Dick,,,0,,,200,,,2025/06/07,currently-reading\n4,Emma,Jane Austen,,,0,,,300,,,2025/06/07,read\n');
  assert.deepEqual(texts(r), ['5: Para registrarlo como leído falta la fecha de fin de lectura.']);
  assert.deepEqual([r.counts.books, r.counts.readings, r.counts.copies], [4, 2, 0]);
  assert.deepEqual([r.plan.editions[0].isbn, r.plan.editions[0].format, r.plan.books[1].wish], ['9788497596824', 'Bolsillo', '2025-06-07']);
});
test('los datos dudosos se avisan y no se inventan', () => {
  const r = csv('Título;ISBN;Adquisición;Librería;Precio pagado;Fecha de adquisición;Estado de lectura;Páginas;Inicio de lectura;Fin de lectura\n'
    + ';;;;;;;;;\n;9788437608563;;;;;;;;\nUno;9,78844E+12;;;;;;;;\nDos;123;Compra;Librería de Ana;9000;31/02/2026;;;;\nTres;;;;;;Leído;100;2026-05-01;2026-04-01\nCuatro;;;;;;Hojeado;;;\nCinco;;;;;;Leyendo;;;\n');
  assert.deepEqual(texts(r).map(t => t.replace(/^\d+: /, '').slice(0, 24)), ['No tiene título. Esta fi', 'Excel recortó el ISBN. S', 'El ISBN «123» no es váli', 'No entendí la fecha «31/', '«Librería de Ana» no es ', 'El fin de la lectura es ', 'No conozco el estado de ', 'Para registrar la lectur']);
  assert.deepEqual([r.counts.books, r.counts.copies, r.counts.readings, r.plan.copies[0].acquisition], [5, 1, 0, 'Otro']);
  assert.throws(() => csv('Nombre completo;Edad\nAna;3'), /Título/);
  assert.throws(() => csv('Título;ISBN'), /no tiene libros/);
});
test('no toca lo que ya existe ni mezcla libros de una misma saga', () => {
  const w = demo.works[0], e = demo.editions.find(x => x.workId === w.id && x.isbn);
  const r = csv(`Título;Autoría;ISBN;Editorial\nOtro título;${w.author};${e.isbn};Otra\n${w.title.toUpperCase()};;;\n${w.title};${w.author};9780306406157;Nueva\n${w.title};Zutano Mengánez;;\n`, demo);
  assert.deepEqual([r.counts.books, r.counts.editions], [1, 1]);
  assert.equal(r.plan.books[0].id, w.id);
  assert.equal(csv('Título;Autoría\nEl anillo: Las dos torres;J. Tolkien\nEl anillo: El retorno;J. Tolkien').counts.books, 2);
  // Un respaldo antiguo no devuelve a la wishlist un libro que ya está en la biblioteca.
  const owned = demo.works.find(x => demo.copies.some(c => demo.editions.find(y => y.id === c.editionId).workId === x.id) && !demo.wishlist.some(y => y.workId === x.id));
  assert.equal(csv(`Título;Autoría;Wishlist\n${owned.title};${owned.author};Sí`, demo).total, 0);
});
test('la planilla vacía usa columnas que se reconocen', async () => {
  const t = await readExcel(await (await writeExcel(template())).arrayBuffer());
  assert.equal(t.Libros.length, 1);
  const row = t.Libros[0].map(h => ({ 'Título': 'Momo', 'Autoría': 'Michael Ende', 'Páginas': 300, Wishlist: 'Sí', 'Estado de lectura': 'Leyendo', 'Página actual': 40 }[h] ?? null));
  const r = review({ Libros: [t.Libros[0], row], Ayuda: t.Ayuda }, empty, TODAY);
  assert.deepEqual([r.issues, r.counts.wishes, r.plan.readings[0].page, r.plan.books[0].wish], [[], 1, 40, TODAY]);
});
test('una lista de cinco mil libros se revisa rápido', () => {
  const rows = [['Título', 'Autoría', 'Editorial'], ...Array.from({ length: 5000 }, (_, i) => [`Libro ${i}`, `Autora ${i % 90}`, 'X'])], from = performance.now();
  assert.equal(review({ Libros: rows }, demo, TODAY).counts.books, 5000);
  assert.ok(performance.now() - from < 3000, `${performance.now() - from} ms`);
});
