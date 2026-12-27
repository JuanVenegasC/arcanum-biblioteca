import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feriaAuthor, findIsbn, groupBooks, mergeEditions, parseFeria, parseGoogle, parseOpenLibrary, parseShop, rank, relatedBook, sameBook, searchCatalog, strayIsbn, toFormat, toIsbn13, toText } from '../src/lib/catalog.ts';

const olDoc = (title, author, isbn, extra = {}) => ({ key: '/works/OL1W', author_name: [author], editions: { numFound: 3, docs: [{ key: '/books/OL1M', title, language: ['spa'], isbn: [isbn], publisher: ['Cátedra'], publish_date: ['2004'], format: ['Paperback'], cover_i: 7, ...extra }] } });
const feria = (name, sku, attributes, description = '') => ({ name, sku, description, categories: [{ name: 'Clásicos Universales' }], attributes: Object.entries(attributes).map(([n, v]) => ({ name: n, terms: [{ name: v }] })) });

test('convierte ISBN-10 y encuentra el ISBN dentro de un enlace', () => {
  assert.equal(toIsbn13('84-376-0856-2'), '9788437608563');
  assert.equal(toIsbn13('978-84-376-0856-3'), '9788437608563');
  assert.equal(toIsbn13('8437608563'), null);
  assert.equal(findIsbn('https://feriachilenadellibro.cl/producto/9788437608563-el-proceso/'), '9788437608563');
  assert.equal(findIsbn('https://tienda.cl/producto/8437608562'), null);
});
test('limpia textos, autores y formatos', () => {
  assert.equal(toText('<p>Rodi&oacute;n &#8211; &quot;A&ntilde;o&quot;<br>dos</p>'), 'Rodi&oacute;n – "Año"\ndos'.replace('&oacute;', 'ó'));
  assert.equal(feriaAuthor('GARCIA MARQUEZ, GABRIEL / DE LA PARRA, ANA'), 'Gabriel Garcia Marquez, Ana de la Parra');
  assert.deepEqual(['Rústico', 'Tapa Dura', 'Mass Market Paperback', 'Caja'].map(toFormat), ['Tapa blanda', 'Tapa dura', 'Bolsillo', 'Sin dato']);
});
test('lee la ficha de la Feria y descarta otros idiomas', () => {
  const [b, ...rest] = parseFeria([
    feria('CRIMEN Y CASTIGO', '9788437608563', { Autor: 'DOSTOYEVSKI, FIODOR', Editorial: 'GALAXIA GUTENBERG', 'Encuadernación': 'Rústico', 'Año Edición': '2026', 'Páginas': '672', Idioma: 'Español' }, '<h4>CRIMEN Y CASTIGO</h4><p>Un estudiante.</p><p>Adquiera <b>X</b> en nuestros locales</p>'),
    feria('THE TRIAL', '9780306406157', { Idioma: 'Inglés' }), feria('Agenda', 'ABC', {}),
  ]);
  assert.equal(rest.length, 0);
  assert.deepEqual([b.title, b.author, b.editions[0].publisher, b.editions[0].year, b.editions[0].pages, b.editions[0].synopsis], ['Crimen y castigo', 'Fiodor Dostoyevski', 'Galaxia Gutenberg', 2026, 672, 'Un estudiante.']);
});
test('Open Library usa un nombre en alfabeto latino y solo español', () => {
  const doc = { ...olDoc('El castillo', 'Франц Кафка', '9788437608563'), author_alternative_name: ['Кафка', 'Franz Kafka'] };
  assert.equal(parseOpenLibrary({ docs: [doc, olDoc('The Trial', 'Kafka', '9780306406157', { language: ['eng'] })] }).map(b => b.author).join(), 'Franz Kafka');
});
test('Google Books conserva solo español', () => {
  const v = (title, language) => ({ volumeInfo: { title, language, authors: ['Ana'], industryIdentifiers: [{ identifier: '8437608562' }], publishedDate: '2004-05', pageCount: 308 } });
  const found = parseGoogle({ items: [v('El proceso', 'es'), v('The Trial', 'en')] });
  assert.deepEqual(found.map(b => [b.title, b.editions[0].isbn, b.editions[0].year]), [['El proceso', '9788437608563', 2004]]);
});
test('un enlace de otra edición se reconoce, y uno de otro libro no se mezcla', () => {
  const url = 'https://www.antartica.cl/el-imperio-final-nacidos-de-la-bruma-1-9788419260246.html';
  assert.equal(strayIsbn(url, '9788418037214'), '9788419260246');
  assert.deepEqual([strayIsbn(url, '9788419260246'), strayIsbn(url, null), strayIsbn('https://www.catalonia.cl/libros/x/', '9788418037214'), strayIsbn(null, '9788418037214')], [null, null, null, null]);
  const mine = { title: 'El imperio final (Nacidos de la bruma 1)', author: 'Brandon Sanderson' };
  assert.ok(relatedBook(mine, { title: 'El Imperio Final. Nacidos de la Bruma 1', author: '' }));
  assert.ok(!relatedBook(mine, { title: 'El imperio', author: 'Ryszard Kapuscinski' }));
  assert.ok(!relatedBook(mine, { title: 'El imperio finalista', author: '' }));
  assert.ok(!relatedBook(mine, { title: 'El pozo de la ascensión', author: 'Brandon Sanderson' }));
});
test('agrupa la misma obra y completa datos entre fuentes sin repetir ediciones', () => {
  assert.ok(sameBook({ title: 'Crimen y castigo', author: 'Fiódor Dostoievski' }, { title: 'CRIMEN Y CASTIGO', author: 'Dostoyevski' }));
  assert.ok(!sameBook({ title: 'El proceso', author: 'Franz Kafka' }, { title: 'El proceso', author: 'Luis Rojas' }));
  const books = groupBooks([...parseOpenLibrary({ docs: [olDoc('El proceso', 'Franz Kafka', '9788437608563')] }), ...parseFeria([feria('EL PROCESO', '9788437608563', { Autor: 'KAFKA, FRANZ', 'Páginas': '308' })])]);
  assert.equal(books.length, 1);
  assert.equal(books[0].editions.length, 1);
  const [e] = mergeEditions(books[0].editions);
  assert.deepEqual([e.pages, e.publisher, e.source, e.coverUrl], [308, 'Cátedra', 'Open Library, Feria Chilena del Libro', 'https://covers.openlibrary.org/b/id/7-L.jpg']);
});
test('ordena por coincidencia y quita lo que no tiene relación', () => {
  const b = (title, author) => ({ title, author, editions: [], works: [] });
  assert.deepEqual(rank([b('Sabotaje', 'Arturo'), b('El castillo', 'Franz Kafka'), b('El proceso', 'Franz Kafka')], 'proceso kafka').map(x => x.title), ['El proceso', 'El castillo']);
});
test('si una fuente falla, la otra igual responde', async () => {
  const good = async () => ({ books: parseFeria([feria('EL PROCESO', '9788437608563', { Autor: 'KAFKA, FRANZ' })]), more: false });
  const page = await searchCatalog('el proceso', 1, undefined, [['Caída', async () => { throw new Error('503'); }], ['Buena', good]]);
  assert.deepEqual([page.books.length, page.failed], [1, ['Caída']]);
});
test('la función de la Feria solo atiende a la cuenta dueña y consulta lo justo', async t => {
  let handler, owner = false;
  const asked = [];
  globalThis.Deno = { env: { get: () => 'https://base.test' }, serve: h => { handler = h; } };
  t.mock.method(globalThis, 'fetch', async url => {
    if (String(url).includes('is_owner')) return Response.json(owner);
    asked.push(String(url));
    return Response.json([{ sku: '9788437608563', name: 'X', prices: { price: '1' } }]);
  });
  await import('../supabase/functions/feria/index.ts');
  const call = (body, headers = { Authorization: 'Bearer x', apikey: 'k' }) => handler(new Request('https://f.test', { method: 'POST', headers, body: JSON.stringify(body) }));
  assert.equal((await call({ isbn: '9788437608563' })).status, 403);
  owner = true;
  assert.equal((await call({ isbn: '9788437608563' }, {})).status, 403);
  assert.equal(asked.length, 0);
  assert.deepEqual(await (await call({ isbn: '9788437608563' })).json(), [{ sku: '9788437608563', name: 'X' }]);
  assert.equal((await call({ search: 'x' })).status, 400);
  await call({ search: 'kafka', size: 9999, page: -3 });
  assert.ok(asked.at(-1).endsWith('?search=kafka&per_page=40&page=1'));
});

test('limpia la ficha leída en una tienda', () => {
  const e = parseShop({ store: 'buscalibre', url: 'https://x.cl/a', isbn: '9788437608563', offers: [], info: { title: 'El Proceso', author: 'Franz Kafka', publisher: 'CATEDRA', year: 'Año 2004', pages: '308 páginas', format: 'https://schema.org/Paperback', genre: 'contemporaneos', synopsis: '<p>Josef K.</p>', cover: null } });
  assert.deepEqual([e.title, e.publisher, e.year, e.pages, e.format, e.genre, e.synopsis], ['El Proceso', 'Catedra', 2004, 308, 'Tapa blanda', 'Contemporaneos', 'Josef K.']);
});
