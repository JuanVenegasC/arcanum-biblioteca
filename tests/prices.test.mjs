import assert from 'node:assert/strict';
import { before, test } from 'node:test';

let handler, pages, asked, saved, targets, owner;
before(async () => {
  globalThis.Deno = { env: { get: k => ({ SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'servidor', ARCANUM_PAUSE_MS: '0' })[k] }, serve: h => { handler = h; } };
  globalThis.fetch = async (url, init) => {
    const u = new URL(url), body = init?.body && JSON.parse(init.body);
    if (u.host === 'base.test') {
      const name = u.pathname.split('/').pop();
      if (name === 'is_owner') return Response.json(owner);
      if (name === 'is_cron_token') return Response.json(body.p_token === 'codigo' && init.headers.apikey === 'servidor');
      if (name === 'price_targets') return Response.json(targets);
      saved.push([name, body]);
      return Response.json(name === 'record_prices' ? body.p_offers.length : null);
    }
    asked.push(url);
    if (u.pathname === '/robots.txt') return new Response(u.host === 'www.buscalibre.cl' ? 'User-agent: *\nDisallow: /*?q=' : '');
    const page = pages[u.pathname + u.search] ?? pages[u.host];
    return typeof page === 'number' ? new Response('', { status: page }) : page === undefined ? new Response('', { status: 404 }) : new Response(page);
  };
});
let mod;
const load = async () => { pages = {}; asked = []; saved = []; targets = []; owner = true; return mod ??= await import('../supabase/functions/precios/index.ts'); };
const call = async (body, headers = { Authorization: 'Bearer x', apikey: 'k' }) => { const r = await handler(new Request('https://f.test', { method: 'POST', headers, body: JSON.stringify(body) })); return [r.status, await r.json()]; };
const ld = o => `<html><script type="application/ld+json">{mal}</script><script type="application/ld+json">${JSON.stringify(o)}</script></html>`;
const offer = (price, state = 'New', stock = 'InStock') => ({ '@type': 'Offer', price, priceCurrency: 'CLP', itemCondition: `http://schema.org/${state}Condition`, availability: `http://schema.org/${stock}` });
const woo = (sku, price, regular, stock = true) => JSON.stringify([{ sku, permalink: 'https://feriachilenadellibro.cl/producto/x/', is_in_stock: stock, prices: { price, regular_price: regular, currency_minor_unit: 0 } }]);

test('robots.txt: gana la regla más específica', async () => {
  const { allowed } = await load(), rules = 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /carro/*\nDisallow: /*?*\nAllow: /lista?c=*\nDisallow: /fin$\n';
  assert.deepEqual(['/libro-x/978/p/1', '/carro/ver', '/libro?x=1', '/lista?c=2', '/fin', '/final'].map(p => allowed(rules, p)), [true, false, false, true, false, true]);
  assert.equal(allowed('User-agent: *\nDisallow: /', '/x'), false);
  assert.equal(allowed('', '/x'), true);
});
test('lee nuevo y usado de una ficha, y respaldos en meta', async () => {
  const { parseProduct, pesos } = await load();
  assert.deepEqual(parseProduct(ld({ '@type': ['Product', 'Book'], isbn: '9789871138142', offers: [offer('24000.00'), offer('10460.00', 'Used'), offer('9000', 'Used', 'OutOfStock')] })),
    { isbn: '9789871138142', offers: [{ condition: 'new', price: 24000, list: null, stock: true }, { condition: 'used', price: 10460, list: null, stock: true }] });
  assert.equal(parseProduct(ld({ '@graph': [{ '@type': 'Product', offers: { ...offer(9.99), priceCurrency: 'USD' } }] })), null);
  assert.deepEqual(parseProduct('<meta property="product:price:amount" content="15990"/><meta property="product:price:currency" content="CLP"/>').offers.map(o => [o.price, o.stock]), [[15990, null]]);
  assert.equal(parseProduct('<p>nada</p>'), null);
  assert.deepEqual(['$ 24.990', '24990.00', 0, 'x', 12].map(pesos), [24990, 24990, null, null, null]);
});
test('solo responde a la cuenta dueña o a la tarea diaria', async () => {
  await load(); owner = false;
  assert.equal((await call({ action: 'refresh' }))[0], 403);
  assert.equal((await call({ action: 'refresh' }, {}))[0], 403);
  assert.equal((await call({ action: 'daily' }, { 'x-arcanum-cron': 'otro' }))[0], 403);
  assert.equal(asked.length, 0);
  assert.equal((await call({ action: 'daily' }, { 'x-arcanum-cron': 'codigo' }))[0], 200);
});
test('un enlace se limpia y se lee; otra edición u otra tienda se rechazan', async () => {
  await load();
  pages['/libro-x/9789871138142/p/1'] = ld({ '@type': 'Product', isbn: '9789871138142', offers: offer('24000.00') });
  const body = { action: 'link', isbn: '9789871138142', url: 'https://buscalibre.cl/libro-x/9789871138142/p/1?utm=1#a' };
  assert.deepEqual(await call(body), [200, { slug: 'buscalibre', url: 'https://www.buscalibre.cl/libro-x/9789871138142/p/1', offers: [{ condition: 'new', price: 24000, list: null, stock: true }] }]);
  assert.match((await call({ ...body, isbn: '9780306406157' }))[1].error, /otra edición/);
  assert.match((await call({ ...body, url: 'https://aticolibros.cl/x' }))[1].error, /a mano/);
  assert.match((await call({ ...body, url: 'http://169.254.169.254/' }))[1].error, /a mano/);
  assert.match((await call({ ...body, url: 'hola' }))[1].error, /no parece un enlace/);
});
test('busca por título y por ISBN en ambas tiendas; sin stock o sin precio no aparece', async () => {
  await load();
  const base = '/wp-json/wc/store/v1/products?', p = (sku, price, stock = true) => JSON.parse(woo(sku, price, price, stock)).map(x => ({ ...x, name: 'X', permalink: 'https://t.cl/' + sku }))[0];
  pages[base + 'search=El%20t%C3%BAnel&per_page=30'] = JSON.stringify([p('9789871138142', '9000'), p('9780306406157', '8000', false), p('9788437608563', '0')]);
  pages[base + 'sku=9791388019999'] = JSON.stringify([p('9791388019999', '7000')]);
  const [, r] = await call({ action: 'find', title: 'El túnel', isbns: ['9791388019999', '9789871138142', 'malo&x=1'] });
  assert.deepEqual(r.items.filter(x => x.store === 'feria').map(x => [x.isbn, x.offers[0].price]), [['9789871138142', 9000], ['9791388019999', 7000]]);
  assert.deepEqual(r.failed.sort(), ['contrapunto', 'ditelibros']);
  assert.ok(!asked.some(u => u.includes('malo')));
});
test('una tienda que falla no detiene a las demás, y si rechaza no se insiste', async () => {
  await load();
  const t = (slug, isbn, url = null) => ({ edition: isbn, isbn, store: slug, slug, url });
  targets = [t('feria', '9780306406157'), t('buscalibre', '1', 'https://www.buscalibre.cl/a'), t('buscalibre', '2', 'https://www.buscalibre.cl/b'), t('catalonia', '3', 'https://www.catalonia.cl/libros/mi-libro/')];
  pages = { '/wp-json/wc/store/v1/products?sku=9780306406157': woo('9780306406157', '12000', '16000'), '/a': 429, '/wp-json/wc/store/v1/products?slug=mi-libro': woo('', '0', '0') };
  const [, r] = await call({ action: 'refresh' });
  assert.deepEqual([r.saved, r.checked, r.pending, r.failed.sort()], [1, 3, 1, ['buscalibre', 'catalonia']]);
  assert.ok(!asked.some(u => u.endsWith('/b')));
  const by = Object.fromEntries(saved.filter(([n]) => n === 'record_prices').map(([, b]) => [b.p_store, b]));
  assert.deepEqual(by.feria.p_offers, [{ condition: 'new', price: 12000, list: 16000, stock: true }]);
  assert.match(by.buscalibre.p_error, /pidió esperar/);
  assert.match(by.catalonia.p_error, /no publica el precio/);
  assert.equal(saved.filter(([n]) => n === 'log_sync').length, 3);
});

test('lee la ficha completa de una página: schema.org y tabla de características', async () => {
  const { parseInfo } = await load();
  const a = parseInfo(ld({ '@type': ['Product', 'Book'], name: 'El túnel', image: ['http://img.cl/a.jpg'], description: 'Un pintor', bookFormat: 'https://schema.org/Paperback', author: { name: 'Ernesto Sabato' }, publisher: { name: 'Booket' }, review: [{ datePublished: '2020-01-01' }], offers: offer(9990) })
    + '<div class="box" id="metadata-año"> 2011 </div><div id="metadata-número páginas"> 158 </div><div id="metadata-encuadernación"> Tapa Blanda </div>');
  assert.deepEqual(a, { title: 'El túnel', author: 'Ernesto Sabato', publisher: 'Booket', year: '2011', pages: '158', format: 'Tapa Blanda', genre: '', synopsis: 'Un pintor', cover: 'https://img.cl/a.jpg' });
  const b = parseInfo('<meta property="og:title" content="L\'amant"><table><tr><th class="label">Autor</th><td data-th="Autor">Marguerite Duras</td></tr><tr><th>Número de páginas</th><td><b>120</b></td></tr></table>');
  assert.deepEqual([b.title, b.author, b.pages, b.cover], ["L'amant", 'Marguerite Duras', '120', null]);
});
test('un enlace pegado entrega ficha y precio; una tienda no autorizada se rechaza sin consultarla', async () => {
  await load();
  pages['/libro-x/9789871138142/p/1'] = ld({ '@type': 'Product', name: 'X', isbn: '9789871138142', offers: offer('24000.00') });
  const [status, r] = await call({ action: 'book', url: 'https://www.buscalibre.cl/libro-x/9789871138142/p/1?a=b' });
  assert.deepEqual([status, r.store, r.isbn, r.info.title, r.offers[0].price], [200, 'buscalibre', '9789871138142', 'X', 24000]);
  const before = asked.length;
  assert.equal((await call({ action: 'book', url: 'https://aticolibros.cl/products/x' }))[0], 422);
  assert.equal(asked.length, before);
});
test('lee las fichas de Contrapunto y Ditelibros: rótulos, ISBN antiguo, precio con coma y agotados', async () => {
  const { parseInfo, parseProduct, pesos } = await load();
  assert.deepEqual(['8,400', '1.234.500', '8,4', '12.345,6'].map(pesos), [8400, 1234500, null, null]);
  const c = parseInfo(ld({ '@type': 'Product', name: 'RAYUELA', offers: offer('14400') }) + '<p><span class="s">EDITORIAL:</span> <a href="/x"> DEBOLSILLO </a ><br><span class="s">N° DE PÁGINAS:</span> 512<br></p>');
  assert.deepEqual([c.title, c.publisher, c.pages], ['RAYUELA', 'DEBOLSILLO', '512']);
  const html = sold => ld({ '@type': 'Product', name: 'Libro Vivir Para Contarla De Gabriel García Márquez', brand: { name: 'FIR DITE' }, offers: { '@type': 'AggregateOffer', price: '8,400', priceCurrency: 'CLP' } })
    + `<div class=" price ${sold}"></div><p><span>Autor<br>Gabriel García Márquez <br>Editorial<br>Debolsillo<br>N° páginas<br>528<br>Encuadernación<br>Tapa Blanda<br>ISBN<br>9875660299</span></p>`;
  const d = parseInfo(html(''));
  assert.deepEqual([d.title, d.author, d.publisher, d.pages, d.format], ['Vivir Para Contarla', 'Gabriel García Márquez', 'Debolsillo', '528', 'Tapa Blanda']);
  assert.deepEqual([parseProduct(html('')).offers[0].stock, parseProduct(html('price--sold-out')).offers[0].stock], [null, false]);
  pages['/products/v'] = html('');
  assert.equal((await call({ action: 'book', url: 'https://ditelibros.cl/products/v' }))[1].isbn, '9789875660298');
});
test('busca con una sola consulta en la página de resultados de cada tienda', async () => {
  await load();
  const q = '/search?q=El%20t%C3%BAnel&type=product', li = (cls, path, alt, body, img = 'a.jpg') => `<li class="${cls}"><a href="/products/${path}?_pos=1"><img src="//t.cl/${img}?v=1&amp;w=5" alt="${alt}"></a>${body}</li>`;
  const cards = [
    li('i', 'el-tunel-4', 'EL TÚNEL', '<div class="caption-with-letter-spacing">ERNESTO SABATO</div><span class="sold-out-message hidden">Agotado</span><div class=" price price--on-sale"> <s>$16.000</s> $14.400 </div>', '9789871138142.2026-1.jpg'),
    li('i', 'libro-el-tunel-de-ernesto-sabato-booket', 'Libro El Túnel De Ernesto Sabato - Booket', '<b>$7,500</b>'),
    li('i sold-out on-sale', 'el-tunel-de-otro', 'Libro El Túnel De Otro', '$9,000'), li('i', 'tunelero', 'Tunelero', '$9,000'), li('i', 'el-tunel-9', 'El túnel', 'sin precio')];
  pages = { [q]: `<ul>${cards.join('')}</ul>` };
  const [, r] = await call({ action: 'find', title: 'El túnel', isbns: [] }), one = r.items.filter(x => x.store === 'contrapunto');
  assert.deepEqual(one.map(x => [x.url, x.isbn, x.info.title, x.info.author, x.info.publisher, x.offers[0].price, x.offers[0].list, x.info.cover]), [
    ['https://contrapunto.cl/products/el-tunel-4', '9789871138142', 'EL TÚNEL', 'ERNESTO SABATO', '', 14400, 16000, 'https://t.cl/9789871138142.2026-1.jpg?v=1&w=5'],
    ['https://contrapunto.cl/products/libro-el-tunel-de-ernesto-sabato-booket', null, 'El Túnel', 'Ernesto Sabato', 'Booket', 7500, null, 'https://t.cl/a.jpg?v=1&w=5']]);
  assert.equal(r.items.filter(x => x.store === 'ditelibros').length, 2);
  assert.equal(asked.filter(u => /contrapunto|ditelibros/.test(u) && !u.endsWith('robots.txt')).length, 2);
  assert.ok(!asked.some(u => /buscalibre|antartica|atico/.test(u)));
  pages[q] = 429;
  assert.ok((await call({ action: 'find', title: 'El túnel', isbns: [] }))[1].failed.includes('ditelibros'));
});

test('al buscar un tomo se piden y aceptan solo los de ese número', async () => {
  const { results } = await import('../supabase/functions/precios/index.ts');
  const li = (path, alt) => `<li><a href="/products/${path}"><img src="//t.cl/a.jpg" alt="${alt}"></a>$10.000</li>`;
  const html = li('one-piece-2', 'One Piece 2') + li('one-piece-n-02-panini', 'One Piece N° 02') + li('one-piece-12', 'One Piece 12') + li('one-piece', 'One Piece') + li('two-piece-2', 'Two Piece 2');
  assert.deepEqual(results(html, 'https://x.cl', 'One Piece', 2).map(r => r.info.title), ['One Piece 2', 'One Piece N° 02']);
  assert.equal(results(html, 'https://x.cl', 'One Piece').length, 4);
});

test('Dame Mi Manga: lee la ficha pegada, busca por tomo y separa la editorial', async () => {
  await load();
  const real = {"sku":"9788419673268","name":"Real 01 &#8211; Ivrea Argentina","permalink":"https://damemimanga.cl/real-01-ivrea-argentina/","is_in_stock":true,"description":"<p>Real se centra en tres jóvenes con realidades muy diferentes pero conectamos por su deseo de superarse a través del basket: Tomomi Nomina, un delincuente juvenil que abandona el colegio consumido por la culpa que le produce haber dejado incapacitada a una chica en un accidente de moto; Kiyokaru Togawa, un atleta que se ve obligado a abandonar su sueño de convertirse en el mejor corredor del país a causa de un cáncer que lo lleva a perder una pierna; Hisanobu Takahashi, la engreida estrella del equipo de basket del colegio en el que estudiaba Tomomi que queda parapléjico tras un accidente.</p>\n<p class=\"dmm-ficha-mc\"><strong>Ficha técnica:</strong> Manga de género deportivo y seinen, editado por Ivrea Argentina. Cantidad de páginas: aproximadamente 200.</p>","images":[{"src":"https://damemimanga.cl/sitio-web/wp-content/uploads/2023/07/9788419673268.jpg"}],"categories":[{"name":"Preventas"},{"name":"Real New Edition"}],"attributes":[{"name":"Editorial","terms":[{"name":"Ivrea Argentina"}]},{"name":"Pais de origen","terms":[{"name":"Argentina"}]},{"name":"Demografía/Género","terms":[{"name":"Deportivo"},{"name":"Seinen"}]},{"name":"Tipo Producto","terms":[{"name":"Manga"}]},{"name":"Autor","terms":[{"name":"Takehiko Inoue"}]}],"prices":{"price":"10191","regular_price":"11990","currency_minor_unit":0}};
  const api = '/wp-json/wc/store/v1/products?', url = 'https://damemimanga.cl/real-01-ivrea-argentina/';
  pages = { [api + 'slug=real-01-ivrea-argentina']: JSON.stringify([real]), [api + 'sku=9788419673268']: JSON.stringify([real]), [api + 'search=Real%2001&per_page=20&page=1']: JSON.stringify([real, { ...real, sku: 'PACK1' }]), [api + 'search=Real%2001&per_page=40']: JSON.stringify([real]) };
  const [status, b] = await call({ action: 'book', url }), { parseShop } = await import('../src/lib/catalog.ts'), f = parseShop(b);
  assert.deepEqual([status, f.title, f.author, f.publisher, f.isbn, f.pages, f.shop.offers[0].price, f.shop.offers[0].list], [200, 'Real 1', 'Takehiko Inoue', 'Ivrea Argentina', '9788419673268', 200, 10191, 11990]);
  assert.ok(f.genre.startsWith('Manga') && !f.synopsis.includes('Ficha') && f.synopsis.startsWith('Real se centra'));
  assert.equal((await call({ action: 'link', isbn: '9788419673268', url }))[1].slug, 'damemimanga');
  assert.equal((await call({ action: 'comics', title: 'Real 1' }))[1].items.length, 1);
  assert.equal((await call({ action: 'comics', title: '9788419673268', isbn: '9788419673268' }))[1].items.length, 1);
  assert.equal((await call({ action: 'find', title: 'Real', volume: 1, comics: true, isbns: [] }))[1].items.filter(x => x.store === 'damemimanga').length, 1);
  asked = [];
  await call({ action: 'find', title: 'Real', volume: 1, isbns: [] });
  assert.ok(!asked.some(u => u.includes('damemimanga')));
});
test('separa editorial, rótulo y ceros en los nombres de las tiendas de manga', async () => {
  const { comicName } = await load();
  for (const [name, title, publisher] of [['Manga Berserk 29 Panini Argentina', 'Berserk 29', 'Panini Argentina'], ['MANGA BERSERK TOMO 09', 'BERSERK TOMO 9', ''], ['Berserk Ultimate N.2 | Panini México', 'Berserk Ultimate N.2', 'Panini México'], ['One Piece 002', 'One Piece 2', ''], ['Batman: No Man&#8217;s Land Vol. 7 &#8211; Tierra De Nadie', 'Batman: No Man&#8217;s Land Vol. 7 – Tierra De Nadie', '']])
    assert.deepEqual(comicName(name), { title, publisher }, name);
});
test('las tiendas de Shopify se leen por sus sugerencias, y las que prohíben buscar no se consultan', async () => {
  await load();
  const p = (title, handle, extra = {}) => ({ title, handle, price: '9900', compare_at_price_max: '12900', available: true, vendor: 'Ivrea', type: 'Manga', image: '//c.cl/a.jpg', ...extra });
  const api = q => `/search/suggest.json?q=${encodeURIComponent(q)}&resources[type]=product&resources[limit]=10`, key = q => { const u = new URL('https://x.cl' + api(q)); return u.pathname + u.search; };
  pages = { [key('One Piece 03')]: JSON.stringify({ resources: { results: { products: [p('Manga One Piece 03 Ivrea Argentina', 'op-3'), p('One Piece TCG 3', 'tcg', { type: 'tcgop' }), p('One Piece 13', 'op-13', { available: false })] } } }) };
  const [, r] = await call({ action: 'find', title: 'One Piece', volume: 3, comics: true, isbns: [] }), mine = r.items.filter(x => x.store === 'mangafans');
  assert.deepEqual(mine.map(x => [x.url, x.info.title, x.info.publisher, x.offers[0].price, x.offers[0].list]), [['https://www.mangafans.cl/products/op-3', 'One Piece 3', 'Ivrea Argentina', 9900, 12900]]);
  assert.ok(!asked.some(u => /kodoku|bananamanga|comixstore|crazyall|tiendapanini|neotokyo|akibara|shazam|universo6/.test(u)));
  // La ficha está frenada: el precio sale igual de las sugerencias.
  pages = { [key('op 3')]: JSON.stringify({ resources: { results: { products: [p('One Piece 3', 'op-3')] } } }), '/products/op-3': 429 };
  assert.equal((await call({ action: 'link', isbn: null, url: 'https://mangafans.cl/products/op-3' }))[1].offers[0].price, 9900);
  const [, b] = await call({ action: 'book', url: 'https://mangafans.cl/products/op-3?x=1' });
  assert.deepEqual([b.info.title, b.info.genre], ['One Piece 3', 'Manga']);
  pages = { '/berserk-n43': ld({ '@type': 'Product', name: 'BERSERK N.43', brand: 'Planet Manga', sku: '9786076444948', offers: offer(9900) }) };
  const [, panini] = await call({ action: 'book', url: 'https://tiendapanini.cl/berserk-n43' });
  assert.deepEqual([panini.isbn, panini.info.title, panini.store], ['9786076444948', 'BERSERK N.43', 'panini']);
});
test('la búsqueda por grupos consulta solo las tiendas pedidas, y entre todos los grupos no falta ninguna', async () => {
  await load();
  pages = {}; asked = [];
  await call({ action: 'search', stores: ['damemimanga', 'encuadro'], title: 'Real', volume: 1, comics: true, isbns: [] });
  assert.deepEqual([...new Set(asked.map(u => new URL(u, 'https://x.cl').host))].filter(h => /\.(cl|com|net)$/.test(h)).sort(), ['damemimanga.cl', 'encuadrocomics.cl']);
  const fs = await import('node:fs'), code = fs.readFileSync('supabase/functions/precios/index.ts', 'utf8'), client = fs.readFileSync('src/data/prices.ts', 'utf8');
  const groups = client.match(/ {2}comics: (\[\[.*\]\])/)[1], listed = [...groups.matchAll(/'(\w+)'/g)].map(m => m[1]).sort();
  const searchable = ['feria', 'catalonia', ...[...code.matchAll(/(\w+): (?:comicWoo|comicShop)\(/g)].map(m => m[1]), ...[...code.matchAll(/(\w+): \{[^\n]*search: t/g)].map(m => m[1])].sort();
  assert.deepEqual(listed, searchable);
});
