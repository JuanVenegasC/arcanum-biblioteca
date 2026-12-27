import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { before, beforeEach, afterEach, test } from 'node:test';

const OWNER = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const dir = new URL('../supabase/migrations/', import.meta.url);
let db;

before(async () => {
  db = new PGlite();
  // Imitación mínima de lo que Supabase ya trae.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    insert into auth.users values ('${OWNER}'), ('${OTHER}');
    create schema cron; create schema net;
    create table cron.job (jobname text primary key, schedule text, command text, active boolean default true);
    create function cron.schedule(a text, b text, c text) returns void language sql as $$ insert into cron.job values (a, b, c) $$;
    create function cron.unschedule(a text) returns void language sql as $$ delete from cron.job where jobname = a $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, delete on storage.objects to anon, authenticated;`);
  for (const file of (await readdir(dir)).sort()) await db.exec((await readFile(new URL(file, dir), 'utf8')).replace(/^create extension.*$/gm, ''));
  await db.query('insert into app_owner (user_id) values ($1)', [OWNER]);
});
beforeEach(() => db.exec('begin'));
afterEach(() => db.exec('rollback'));

const as = (role, id = '') => db.exec(`set local role ${role}; set local "request.jwt.claim.sub" = '${id}'`);
const one = async (sql, args) => (await db.query(sql, args)).rows[0];
async function fails(sql, args) {
  await db.exec('savepoint s');
  await assert.rejects(db.query(sql, args));
  await db.exec('rollback to s');
}
async function seed() {
  const book = (await one(`insert into books (title) values ('Drácula') returning id`)).id;
  const edition = (await one('insert into editions (book_id, page_count) values ($1, 480) returning id', [book])).id;
  const store = (await one(`select id from stores where slug = 'feria'`)).id;
  return { book, edition, store };
}
const addOffer = ({ edition, store }, condition, price, shipping) => one(
  `insert into offers (edition_id, store_id, condition, url, price_clp, shipping_clp)
   values ($1, $2, $3, 'https://example.com/libro', $4, $5) returning *`, [edition, store, condition, price, shipping]);

test('valida el dígito verificador del ISBN-13', async () => {
  assert.deepEqual(await one(`select is_valid_isbn13('9780306406157') ok, is_valid_isbn13('9780306406158') bad, is_valid_isbn13('abc') text`), { ok: true, bad: false, text: false });
});
test('la cuenta dueña accede; otra cuenta y las visitas no', async () => {
  await seed();
  await as('authenticated', OWNER);
  assert.equal((await one('select count(*)::int n from books')).n, 1);
  await as('authenticated', OTHER);
  assert.equal((await one('select is_owner() ok')).ok, false);
  assert.equal((await one('select count(*)::int n from books')).n, 0);
  await fails(`insert into books (title) values ('Intruso')`);
  await fails(`insert into profiles (name) values ('Intruso')`);
  await fails('select * from app_owner');
  await db.exec('reset role');
  await as('anon');
  await fails('select * from books');
  await fails('select is_owner()');
});
test('no se pueden crear datos personales a nombre de otra cuenta', async () => {
  await as('authenticated', OWNER);
  await fails('insert into collections (user_id, name) values ($1, $2)', [OTHER, 'Ajena']);
  await db.query(`insert into collections (name) values ('Propia')`);
});
test('la tarea del servidor puede guardar precios', async () => {
  const ids = await seed();
  await as('service_role');
  await addOffer(ids, 'new', 15900, null);
  assert.equal((await one('select count(*)::int n from price_history')).n, 1);
});
test('todas las tablas tienen seguridad por fila', async () => {
  const { rows } = await db.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`);
  assert.deepEqual(rows, []);
});
test('nuevo y usado conviven; el despacho desconocido no da total', async () => {
  await as('authenticated', OWNER);
  const ids = await seed();
  assert.equal((await addOffer(ids, 'new', 15900, 3900)).total_clp, 19800);
  assert.equal((await addOffer(ids, 'used', 8900, null)).total_clp, null);
});
test('el historial registra cambios, no revisiones iguales', async () => {
  await as('authenticated', OWNER);
  const offer = await addOffer(await seed(), 'new', 15900, null);
  await db.query('update offers set checked_at = now() where id = $1', [offer.id]);
  await db.query(`update offers set price_clp = 12900, checked_at = now() + interval '1 day' where id = $1`, [offer.id]);
  const { rows } = await db.query('select price_clp from price_history order by observed_at');
  assert.deepEqual(rows.map(r => r.price_clp), [15900, 12900]);
});
test('un cambio de precio genera un solo aviso', async () => {
  await as('authenticated', OWNER);
  const ids = await seed(), offer = await addOffer(ids, 'new', 15900, null), h = (await one('select id from price_history')).id;
  const sql = `insert into notifications (book_id, offer_id, history_id, kind, old_price_clp, new_price_clp) values ($1, $2, $3, $4, 17000, 15900)`;
  await db.query(sql, [ids.book, offer.id, h, 'any_drop']);
  await fails(sql, [ids.book, offer.id, h, 'target_price']);
});
test('la compra saca de wishlist, borra alertas y conserva la lectura', async () => {
  await as('authenticated', OWNER);
  const { book, edition, store } = await seed();
  const wish = (await one('insert into wishlist (book_id) values ($1) returning id', [book])).id;
  await db.query(`insert into price_alerts (wishlist_id, kind) values ($1, 'any_drop')`, [wish]);
  await db.query(`select save_progress($1, 40, 'reading')`, [edition]);
  await db.query(`select register_purchase($1, $2, 'new', 15900, 3000, '2026-12-26')`, [edition, store]);
  assert.deepEqual(await one(`select (select count(*)::int from wishlist) wish, (select count(*)::int from price_alerts) alerts,
    (select current_page from reading_progress) page, (select count(*)::int from library) copies, (select paid_clp from purchases) paid`),
  { wish: 0, alerts: 0, page: 40, copies: 1, paid: 18900 });
});
test('una compra inválida no cambia nada', async () => {
  await as('authenticated', OWNER);
  const { book, edition, store } = await seed();
  await db.query('insert into wishlist (book_id) values ($1)', [book]);
  await fails(`select register_purchase($1, $2, 'new', null, null, '2026-12-26')`, [edition, store]);
  assert.deepEqual(await one('select (select count(*)::int from wishlist) wish, (select count(*)::int from library) copies'), { wish: 1, copies: 0 });
});
test('los avances cuentan páginas por año, con correcciones y relecturas', async () => {
  await as('authenticated', OWNER);
  const { edition } = await seed();
  const save = (page, status, date) => db.query('select save_progress($1, $2, $3, $4)', [edition, page, status, date]);
  await save(200, 'reading', '2025-12-20');
  await save(180, 'reading', '2025-12-21');
  await save(null, 'read', '2026-01-10');
  await save(50, 'reading', '2026-02-01');
  const { rows } = await db.query('select extract(year from read_on)::int y, sum(to_page - from_page)::int n from reading_history group by 1 order by 1');
  assert.deepEqual(rows, [{ y: 2025, n: 180 }, { y: 2026, n: 350 }]);
  assert.equal((await one('select count(*)::int n from reading_progress')).n, 2);
  await fails(`select save_progress($1, 481, 'reading')`, [edition]);
});
test('las alertas exigen los datos de su tipo', async () => {
  await as('authenticated', OWNER);
  const { book } = await seed();
  const id = (await one('insert into wishlist (book_id) values ($1) returning id', [book])).id;
  await fails(`insert into price_alerts (wishlist_id, kind) values ($1, 'target_price')`, [id]);
  await fails(`insert into price_alerts (wishlist_id, kind, percent) values ($1, 'percent_drop', 15)`, [id]);
  await db.query(`insert into price_alerts (wishlist_id, kind, percent, reference_clp) values ($1, 'percent_drop', 15, 20000)`, [id]);
});
test('crear un libro reutiliza autores, valida el ISBN y crea la alerta inicial', async () => {
  await as('authenticated', OWNER);
  const create = (title, isbn) => one(`select create_book($1, '{Franz Kafka}', '{Ficción}', '', $2, 'Cátedra', 2004, 308, 'paperback', null, 'manual', true) id`, [title, isbn]);
  await create('El proceso', '9788437608563');
  await create('El castillo', null);
  assert.deepEqual(await one('select (select count(*)::int from authors) authors, (select count(*)::int from wishlist) wish, (select count(*)::int from price_alerts) alerts'), { authors: 1, wish: 2, alerts: 2 });
  await fails(`select create_book('Otro', '{}', '{}', '', '9788437608563', '', null, 100, 'paperback', null, 'manual', false)`);
  await fails(`select create_book('Otro', '{}', '{}', '', '9788437608560', '', null, 100, 'paperback', null, 'manual', false)`);
});
test('corregir un ejemplar actualiza o elimina su compra', async () => {
  await as('authenticated', OWNER);
  const { edition, store } = await seed();
  const { id } = await one(`select register_purchase($1, $2, 'new', 15900, 3000, '2026-12-26') id`, [edition, store]);
  await db.query(`select update_copy($1, $2, 'purchase', 'used', '2026-12-20', $3, 9000, null)`, [id, edition, store]);
  assert.equal((await one('select paid_clp from purchases')).paid_clp, 9000);
  await db.query(`select update_copy($1, $2, 'gift', 'used', '2026-12-20', null, null, null)`, [id, edition]);
  assert.equal((await one('select count(*)::int n from purchases')).n, 0);
});
test('la configuración inicial se puede repetir y conserva su fecha', async () => {
  await as('authenticated', OWNER);
  await db.query(`select save_setup('Alex', 'Ñuñoa', 'dark', false, 12, 4000, 40000)`);
  await db.query(`select save_setup('Alex', 'Ñuñoa', 'light', false, 20, 5000, 30000)`);
  assert.deepEqual(await one('select (select books from reading_goals) books, (select amount_clp from budgets) budget, (select theme from settings) theme, (select onboarded_at is not null from settings) ok'), { books: 20, budget: 30000, theme: 'light', ok: true });
});
test('retomar un libro abandonado no cuenta sus páginas dos veces', async () => {
  await as('authenticated', OWNER);
  const { edition } = await seed();
  for (const [page, status] of [[100, 'reading'], [100, 'abandoned'], [120, 'reading']]) await db.query('select save_progress($1, $2, $3)', [edition, page, status]);
  assert.deepEqual(await one('select sum(to_page - from_page)::int pages, (select count(*)::int from reading_progress) readings from reading_history'), { pages: 120, readings: 1 });
});
test('las visitas no pueden ejecutar ninguna función', async () => {
  const { rows } = await db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute')`);
  assert.deepEqual(rows, []);
});
test('corregir un libro reemplaza autores y géneros', async () => {
  const { book } = await seed();
  await as('authenticated', OWNER);
  await db.query(`select update_book($1, 'Drácula', '{bram stoker}', '{Terror}', '')`, [book]);
  await db.query(`select update_book($1, 'Drácula ', '{Bram Stoker,Otra Persona}', '{Gótico}', 'Un conde')`, [book]);
  assert.deepEqual(await one(`select b.title, b.synopsis, (select string_agg(a.name, ',' order by x.position) from book_authors x join authors a on a.id = x.author_id) people,
    (select string_agg(g.name, ',') from book_genres x join genres g on g.id = x.genre_id) kinds from books b`), { title: 'Drácula', synopsis: 'Un conde', people: 'Bram Stoker,Otra Persona', kinds: 'Gótico' });
});
test('corregir las páginas ajusta la lectura abierta y protege el avance', async () => {
  const { book, edition } = await seed();
  await as('authenticated', OWNER);
  await db.query(`select save_progress($1, 200, 'reading')`, [edition]);
  const save = `select save_edition($1, $2, null, 'Alianza', 1999, $3, 'pocket', null, 'manual')`;
  await fails(save, [edition, book, 150]);
  await fails(save, [edition, book, null]);
  await db.query(save, [edition, book, 500]);
  assert.equal((await one('select total_pages n from reading_progress')).n, 500);
  await db.query(save, [null, book, 300]);
  assert.equal((await one('select count(*)::int n from editions')).n, 2);
});
test('solo se elimina un libro sin ejemplares ni avances', async () => {
  const a = await seed(), b = await seed();
  await as('authenticated', OWNER);
  await db.query(`select save_progress($1, 10, 'reading')`, [a.edition]);
  await fails('select delete_book($1)', [a.book]);
  await db.query(`insert into library (edition_id, acquisition, condition, acquired_on) values ($1, 'gift', 'new', '2026-01-01')`, [b.edition]);
  await fails('select delete_book($1)', [b.book]);
  await db.query('delete from library');
  await db.query('select delete_book($1)', [b.book]);
  assert.equal((await one('select count(*)::int n from books')).n, 1);
});
test('solo la cuenta dueña sube portadas', async () => {
  const upload = `insert into storage.objects (bucket_id, name) values ('covers', 'a.jpg')`;
  await as('authenticated', OTHER); await fails(upload);
  await db.exec('reset role'); await as('anon'); await fails(upload);
  await db.exec('reset role'); await as('authenticated', OWNER); await db.query(upload);
  await fails(`insert into storage.objects (bucket_id, name) values ('otro', 'a.jpg')`);
});

async function wished(alerts) {
  await as('authenticated', OWNER);
  const ids = await seed(), wish = (await one('insert into wishlist (book_id) values ($1) returning id', [ids.book])).id;
  for (const [kind, percent, target, reference] of alerts) await db.query('insert into price_alerts (wishlist_id, kind, percent, target_clp, reference_clp) values ($1, $2, $3, $4, $5)', [wish, kind, percent, target, reference]);
  const read = (price, stock = true, url = 'https://tienda.cl/a', condition = 'new') => db.query('select record_prices($1, $2, $3, $4, null)', [ids.edition, ids.store, url, JSON.stringify(price ? [{ condition, price, list: null, stock }] : [])]);
  const notices = async () => (await db.query('select kind, old_price_clp o, new_price_clp n from notifications order by new_price_clp desc')).rows.map(x => [x.kind, x.o, x.n]);
  return { ...ids, read, notices };
}
test('cualquier bajada avisa una vez; subir, repetir o aparecer no avisa', async () => {
  const { read, notices } = await wished([['any_drop']]);
  await read(20000); await read(20000); await read(22000); await read(null);
  assert.deepEqual(await notices(), []);
  await read(22000); await read(18000); await read(18000);
  assert.deepEqual(await notices(), [['any_drop', 22000, 18000]]);
  await read(9000, true, 'https://tienda.cl/b', 'used');
  assert.equal((await notices()).length, 1);
});
test('objetivo y porcentaje avisan solo al cruzar el límite, con el mejor precio entre tiendas', async () => {
  const { read, notices } = await wished([['target_price', null, 15000, null], ['percent_drop', 10, null, 20000]]);
  await read(20000); await read(19000); assert.deepEqual(await notices(), []);
  await read(17900); await read(17000);
  await read(14000, false, 'https://tienda.cl/b');
  assert.deepEqual(await notices(), [['percent_drop', 19000, 17900]]);
  await read(14500, true, 'https://tienda.cl/b');
  await read(14000);
  assert.deepEqual(await notices(), [['percent_drop', 19000, 17900], ['target_price', 17000, 14500]]);
});
test('el objetivo avisa aunque el libro no tuviera precio antes', async () => {
  const { read, notices } = await wished([['target_price', null, 15000, null]]);
  await read(12000);
  assert.deepEqual(await notices(), [['target_price', null, 12000]]);
});
test('un error de la tienda conserva el precio; lo que deja de venderse queda agotado', async () => {
  const { edition, store, read } = await wished([]);
  await read(12000);
  await db.query('select record_prices($1, $2, null, $3, $4)', [edition, store, '[]', 'No respondió']);
  assert.deepEqual(await one('select price_clp, in_stock from offers'), { price_clp: 12000, in_stock: true });
  assert.equal((await one('select error from price_checks')).error, 'No respondió');
  await read(null);
  assert.deepEqual(await one('select price_clp, in_stock from offers'), { price_clp: 12000, in_stock: false });
});
test('solo se consultan libros de la wishlist que toca revisar', async () => {
  const { book, edition, store } = await wished([]), n = async () => (await one('select price_targets(null, 30) t')).t.map(x => x.slug).sort().join();
  assert.equal(await n(), '');
  await db.query(`update editions set isbn13 = '9780306406157' where id = $1`, [edition]);
  await db.query(`insert into offers (edition_id, store_id, condition, url, price_clp) select $1, id, 'new', 'https://x.cl/' || slug, 9000 from stores where slug in ('buscalibre', 'atico')`, [edition]);
  assert.equal(await n(), 'buscalibre,feria');
  await db.query('select record_prices($1, $2, null, $3, null)', [edition, store, '[]']);
  assert.equal(await n(), 'buscalibre');
  await db.query('delete from wishlist where book_id = $1', [book]);
  assert.equal(await n(), '');
});
test('la revisión diaria solo la cambia la cuenta dueña y su código queda oculto', async () => {
  const url = 'https://abcd1234.supabase.co', on = 'select set_daily_prices(true, $1)';
  await as('authenticated', OTHER); await fails(on, [url]);
  await db.exec('reset role'); await as('authenticated', OWNER);
  await fails(on, ['https://malo.example']);
  await db.query(on, [url]); await db.query(on, [url]);
  assert.equal((await one('select daily_prices_active() a')).a, true);
  await fails('select * from private.cron_token'); await fails(`select is_cron_token('x')`);
  await db.exec('reset role');
  const { token } = await one('select token from private.cron_token'), { command } = await one('select command from cron.job');
  assert.ok(command.includes(url + '/functions/v1/precios') && !command.includes(token));
  await as('service_role'); assert.equal((await one('select is_cron_token($1) ok', [token])).ok, true);
  await db.exec('reset role'); await as('authenticated', OWNER);
  await db.query('select set_daily_prices(false, null)');
  assert.equal((await one('select daily_prices_active() a')).a, false);
});
test('importar crea todo en una operación y, si algo falla, no deja nada', async () => {
  const { store } = await seed();
  await as('authenticated', OWNER);
  const old = (await one('select id, (select id from editions where book_id = b.id) edition from books b'));
  const edition = (book, isbn, work = null) => ({ id: null, book, isbn, publisher: 'Nova', year: 2020, pages: 200, format: 'pocket', cover: null, work });
  const plan = {
    books: [{ id: old.id, wish: null, alerts: null, collections: ['Clásicos'] }, { id: null, wish: '2025-03-04', alerts: null, collections: ['Clásicos'] }, { id: null, wish: '2025-03-05', alerts: [{ kind: 'target_price', condition: 'used', percent: null, target: 9000, reference: null, enabled: false }], collections: [] }],
    editions: [{ id: old.edition, book: 0 }, edition(1, '9780306406157', { title: 'Uno', authors: ['Ana', 'Luis'], genres: ['Terror'], synopsis: 'x' }), edition(1, null), edition(2, null, { title: 'Dos', authors: [], genres: [], synopsis: '' }), edition(0, null)],
    copies: [{ edition: 2, acquisition: 'purchase', condition: 'used', date: '2025-01-01', store, price: 5000, shipping: null }, { edition: 0, acquisition: 'gift', condition: 'new', date: '2025-01-02', store: null, price: null, shipping: null }],
    readings: [{ edition: 1, status: 'read', page: 200, pages: 200, start: '2025-01-01', end: '2025-01-09', advances: [{ date: '2025-01-05', from: 0, to: 90 }, { date: '2025-01-09', from: 90, to: 200 }] }, { edition: 2, status: 'reading', page: 10, pages: 200, start: null, end: null, advances: [] }],
    offers: [{ edition: 1, store, condition: 'new', url: null, price: 8000, list: null, shipping: 0, stock: true, checked: '2025-05-05T10:00', history: [{ date: '2025-05-01', price: 9000 }, { date: '2025-05-05', price: 8000 }] }],
  };
  await db.query('select import_library($1)', [JSON.stringify(plan)]);
  const n = async sql => (await one(`select count(*)::int n from ${sql}`)).n;
  assert.deepEqual([await n('books'), await n('editions'), await n('library'), await n('purchases'), await n('reading_progress'), await n('reading_history'), await n('collections'), await n('collection_books'), await n('notifications')], [3, 5, 2, 1, 2, 2, 1, 2, 0]);
  assert.deepEqual((await db.query("select kind, condition, enabled from price_alerts order by kind")).rows, [{ kind: 'any_drop', condition: 'new', enabled: true }, { kind: 'target_price', condition: 'used', enabled: false }]);
  assert.deepEqual((await db.query('select price_clp p from price_history order by observed_at')).rows.map(r => r.p), [9000, 8000, 8000]);
  assert.equal((await one("select count(*)::int n from editions e join books b on b.id = e.book_id where b.title = 'Uno'")).n, 2);
  await fails('select import_library($1)', [JSON.stringify({ ...plan, books: [{ id: null, wish: null, alerts: null, collections: [] }], editions: [edition(0, null, { title: 'Tres', authors: [], genres: [], synopsis: '' })], copies: [{ edition: 0, acquisition: 'gift', condition: 'new', date: 'mala' }] })]);
  assert.equal(await n('books'), 3);
  await as('authenticated', OTHER);
  await fails('select import_library($1)', [JSON.stringify({ books: [{ id: null, wish: null, collections: [] }], editions: [edition(0, null, { title: 'Intruso', authors: [], genres: [], synopsis: '' })], copies: [], readings: [], offers: [] })]);
});

const SET = [['Death Note', 'manga'], [null, ['Ohba', 'Obata'], ['Suspenso'], 'Norma', 'paperback', 200]];
const volumes = (from, to, place, { total = null, series = SET[0][0], kind = SET[0][1] } = {}) => ['select add_volumes($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)', [series, kind, from, to, total, ...SET[1].slice(1), place, 'new', '2026-12-01']];
const tomes = async () => (await db.query('select b.title, b.volume, exists (select 1 from wishlist w where w.book_id = b.id) wished, (select count(*)::int from library l join editions e on e.id = l.edition_id where e.book_id = b.id) copies from books b where series_id is not null order by volume')).rows;
test('agregar tomos crea los que faltan y no repite nada', async () => {
  await as('authenticated', OWNER);
  await db.query(...volumes(2, 3, 'wishlist'));
  await db.query(...volumes(1, 4, 'library', { series: ' death note ', total: 12 }));
  await db.query(...volumes(1, 5, 'none'));
  assert.deepEqual(await tomes(), [1, 2, 3, 4, 5].map(n => ({ title: `Death Note ${n}`, volume: n, wished: false, copies: n < 5 ? 1 : 0 })));
  await db.query(...volumes(4, 6, 'wishlist'));
  assert.deepEqual((await tomes()).map(t => t.wished), [false, false, false, false, true, true], 'lo que ya tienes no vuelve a la wishlist');
  assert.deepEqual((await db.query('select title, kind, total_volumes from series')).rows, [{ title: 'Death Note', kind: 'manga', total_volumes: 12 }]);
  await fails(...volumes(5, 4, 'none'));
  await fails(...volumes(1, 300, 'none'));
  await fails(...volumes(7, 8, 'otro'));
});
test('una serie cambia con sus tomos, no admite repetidos y se borra al quedar vacía', async () => {
  await as('authenticated', OWNER);
  await db.query(...volumes(1, 2, 'none'));
  await db.query(...volumes(1, 1, 'none', { series: 'Batman', kind: 'comic' }));
  const id = async title => (await one('select id from series where title = $1', [title])).id, book = async title => (await one('select id from books where title = $1', [title])).id;
  await db.query('select edit_series($1, $2, $3, $4)', [await id('Death Note'), 'Cuaderno', 'comic', 12]);
  assert.deepEqual((await db.query("select title, kind from books where series_id = $1 order by volume", [await id('Cuaderno')])).rows, [{ title: 'Cuaderno 1', kind: 'comic' }, { title: 'Cuaderno 2', kind: 'comic' }]);
  await fails('select edit_series($1, $2, $3, $4)', [await id('Cuaderno'), 'BATMAN', 'comic', null]);
  await fails('select set_series($1, $2, $3, $4)', [await book('Cuaderno 2'), 'comic', 'Cuaderno', 1]);
  await db.query('select delete_book($1)', [await book('Batman 1')]);
  await db.query('select save_work($1, $2, $3, $4, null, $5, null, 9)', [await book('Cuaderno 1'), 'Suelto', ['Ohba'], [], 'book']);
  assert.deepEqual((await db.query('select title from series')).rows, [{ title: 'Cuaderno' }]);
  assert.equal((await one("select volume from books where title = 'Suelto'")).volume, null);
});
test('importar conserva el tipo, la serie y el tomo', async () => {
  await as('authenticated', OWNER);
  const edition = (book, work) => ({ id: null, book, isbn: null, publisher: null, year: null, pages: null, format: 'unknown', cover: null, work });
  const work = (title, extra) => ({ title, authors: ['Ohba'], genres: [], synopsis: '', ...extra }), books = [1, 2].map(() => ({ id: null, wish: null, alerts: null, collections: [] }));
  await db.query('select import_library($1)', [JSON.stringify({ books, editions: [edition(0, work('Death Note 3', { kind: 'manga', series: 'Death Note', volume: 3, total: 12 })), edition(1, work('Antiguo'))], copies: [], readings: [], offers: [] })]);
  assert.deepEqual((await db.query('select b.title, b.kind, b.volume, s.title series, s.total_volumes total from books b left join series s on s.id = b.series_id order by b.title')).rows,
    [{ title: 'Antiguo', kind: 'book', volume: null, series: null, total: null }, { title: 'Death Note 3', kind: 'manga', volume: 3, series: 'Death Note', total: 12 }]);
  await as('authenticated', OTHER);
  assert.equal((await db.query('select * from series')).rows.length, 0);
});

test('Dame Mi Manga se revisa para mangas; un libro, solo con su enlace', async () => {
  const { book, edition } = await wished([]), slugs = async () => (await one('select price_targets(null, 30) t')).t.map(x => x.slug + (x.url ? ' enlace' : '')).sort().join();
  await db.query("update editions set isbn13 = '9780306406157' where id = $1", [edition]);
  assert.equal(await slugs(), 'feria');
  await db.query("insert into offers (edition_id, store_id, condition, url, price_clp) select $1, id, 'new', 'https://x.cl/a', 9000 from stores where slug = 'damemimanga'", [edition]);
  assert.equal(await slugs(), 'damemimanga enlace,feria');
  await db.query("update books set kind = 'manga' where id = $1", [book]);
  assert.equal(await slugs(), 'damemimanga,feria');
});

test('las tiendas de manga quedan registradas y las que piden permiso no se revisan solas', async () => {
  const modes = Object.fromEntries((await db.query('select slug, mode from stores')).rows.map(s => [s.slug, s.mode]));
  assert.equal(Object.keys(modes).length, 30);
  assert.deepEqual(['kodoku', 'bananamanga', 'comixstore', 'crazyallcomics'].map(s => modes[s]), Array(4).fill('manual'));
  assert.equal(modes.panini, 'semi_automatic');
  // La función conoce cada tienda que la base promete leer.
  const code = (await import('node:fs')).readFileSync('supabase/functions/precios/index.ts', 'utf8');
  for (const [slug, mode] of Object.entries(modes)) if (mode === 'semi_automatic') assert.match(code, new RegExp(`\\b${slug}['"]?: `), slug);
});
