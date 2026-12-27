// Arcanum: lee precios de librerías que lo permiten, solo para los libros de la wishlist, y la ficha de un enlace que se pegue.
// Respeta robots.txt, se identifica, espera entre consultas y conserva el último precio si una tienda falla.
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (r: Request) => Promise<Response>): void };

const AGENT = 'Arcanum/1.0 (biblioteca personal)';
const PAUSE = Number(Deno.env.get('ARCANUM_PAUSE_MS') ?? 1500); // entre consultas a la misma tienda
const BUDGET = 90_000; // tiempo máximo por llamada; lo pendiente queda para la siguiente
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const send = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

type Json = Record<string, unknown>;
interface Price { condition: 'new' | 'used'; price: number; list: number | null; stock: boolean | null }
/** Datos del libro tal como los publica la tienda. La aplicación los limpia. */
interface Info { title: string; author: string; publisher: string; year: string; pages: string; format: string; genre: string; synopsis: string; cover: string | null }
interface Reading { url: string | null; isbn: string | null; offers: Price[]; info?: Info }
interface Target { edition: string; isbn: string | null; store: string; slug: string; url: string | null }
interface Store {
  hosts: string[];
  /** Página de resultados, solo si la tienda permite consultarla (Buscalibre y Antártica la prohíben en robots.txt). */
  search?: (title: string) => string;
  /** Tienda de manga y cómics que se puede buscar: por el catálogo de WooCommerce o por las sugerencias de Shopify. */
  comics?: 'woo' | 'shopify';
  /** Escribe «02» en vez de «2» en los primeros tomos. */
  zeros?: boolean;
  /** No publica ISBN en su catálogo. */
  blind?: boolean;
  /** Pausa propia entre consultas, en milisegundos, para tiendas con límites más estrictos. */
  pause?: number;
  read(url: string | null, isbn: string | null, full?: boolean): Promise<Reading>;
}
/** Error con un texto que se puede mostrar. */
class Notice extends Error {}

/* ---------- Tiendas ---------- */
const MANGA = 'https://damemimanga.cl';
const siteOf = (host: string) => `https://${host}`, slugIn = (url: string) => new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '';
const both = (host: string) => [host, host.startsWith('www.') ? host.slice(4) : 'www.' + host];
const comicWoo = (host: string, more: Partial<Store> = {}): Store => ({ hosts: both(host), comics: 'woo', ...more, read: (url, isbn, full) => woo(siteOf(host), url ? `slug=${encodeURIComponent(slugIn(url))}` : `sku=${isbn}`, full) });
/** Shopify frena las fichas mucho antes que las sugerencias de su buscador: el precio diario se lee ahí. */
const comicShop = (host: string): Store => ({
  hosts: both(host), comics: 'shopify', zeros: true, pause: 10_000,
  // Estas tiendas frenan casi siempre la lectura de fichas; su buscador trae lo mismo y responde.
  read: async url => (await suggest(siteOf(host), slugIn(url!).replaceAll('-', ' '))).find(r => slugIn(r.url!) === slugIn(url!)) ?? comicPage(url!),
});
const comicLink = (host: string): Store => ({ hosts: both(host), read: url => comicPage(url!) });
const STORES: Record<string, Store> = {
  feria: {
    hosts: ['feriachilenadellibro.cl', 'www.feriachilenadellibro.cl'],
    read: (url, isbn, full) => woo('https://feriachilenadellibro.cl', `sku=${isbnIn(url ?? '') ?? isbn}`, full),
  },
  catalonia: {
    hosts: ['www.catalonia.cl', 'catalonia.cl'],
    read: async (url, _, full) => ({ ...await woo('https://www.catalonia.cl', `slug=${encodeURIComponent(new URL(url!).pathname.split('/').filter(Boolean).at(-1) ?? '')}`, full), url }),
  },
  damemimanga: comicWoo('damemimanga.cl', { zeros: true }),
  nubecomics: comicWoo('nubecomics.com', { zeros: true }), bazarhistorias: comicWoo('bazarhistorias.cl'), bazinga: comicWoo('bazingacomics.cl'),
  porcinomangas: comicWoo('porcinomangas.cl', { zeros: true, blind: true }), ashcomics: comicWoo('ashcomics.cl', { blind: true }),
  ramenmanga: comicShop('ramenmanga.cl'), mangafans: comicShop('www.mangafans.cl'), comarca: comicShop('comarcadelhobby.cl'), goblin: comicShop('clubdelgoblin.com'),
  encuadro: comicShop('encuadrocomics.cl'), todocomics: comicShop('todocomics.cl'), piedrabruja: comicShop('piedrabruja.cl'),
  panini: comicLink('tiendapanini.cl'), neotokyo: comicLink('www.neotokyo.cl'), akibara: comicLink('akibara.cl'), shazam: comicLink('www.shazamcomics.cl'), universo6: comicLink('universo6.cl'),
  buscalibre: { hosts: ['www.buscalibre.cl', 'buscalibre.cl'], read: (url, _, full) => page(url!, full) },
  antartica: { hosts: ['www.antartica.cl', 'antartica.cl'], read: (url, _, full) => page(url!, full) },
  contrapunto: { hosts: ['contrapunto.cl', 'www.contrapunto.cl'], search: t => `/search?q=${encodeURIComponent(t)}&type=product`, pause: 10_000, read: (url, _, full) => page(url!, full) },
  ditelibros: { hosts: ['ditelibros.cl', 'www.ditelibros.cl'], search: t => `/search?q=${encodeURIComponent(t)}&type=product`, pause: 10_000, read: (url, _, full) => page(url!, full) },
};

const isbnIn = (text: string) => text.match(/97[89]\d{10}/)?.[0] ?? null;
/** ISBN escrito en la ficha; el antiguo, de 10 cifras, se convierte al actual. */
function isbnFrom(text = ''): string | null {
  const s = text.replace(/[\s-]/g, ''), old = s.match(/^(\d{9})[\dXx]$/)?.[1];
  if (!old) return isbnIn(s);
  const base = '978' + old;
  return base + (10 - [...base].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10) % 10;
}
/** Pesos chilenos enteros, o null si no es un precio creíble. */
export function pesos(value: unknown): number | null {
  const text = String(value ?? '').replace(/[$\s]/g, ''), n = Math.round(Number(/^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(text) ? text.replace(/[.,]/g, '') : text));
  return n >= 500 && n <= 3_000_000 ? n : null;
}

interface Product { sku?: string; name: string; description?: string; permalink: string; is_in_stock: boolean; prices: Json; images?: { src: string }[]; categories?: { name: string }[]; attributes?: { name: string; terms?: { name: string }[] }[] }
/** API pública de catálogo de WooCommerce. */
const products = async (site: string, query: string) => JSON.parse(await get(`${site}/wp-json/wc/store/v1/products?${query}`)) as Product[];
function fromProduct(p: Product, site: string): Reading {
  const unit = 10 ** Number(p.prices.currency_minor_unit ?? 0), price = pesos(Number(p.prices.price) / unit), list = pesos(Number(p.prices.regular_price) / unit);
  const facts = new Map((p.attributes ?? []).map(a => [plain(a.name), a.terms?.[0]?.name ?? '']));
  const info: Info = { ...fromFacts(facts), title: p.name, genre: p.categories?.[0]?.name ?? '', synopsis: p.description ?? '', cover: https(p.images?.[0]?.src) };
  if (site.includes('catalonia')) info.publisher ||= 'Catalonia';
  if (Object.values(STORES).some(s => s.comics === 'woo' && siteOf(s.hosts[0]) === site)) {
    // «Real 01 – Ivrea Argentina»: Dame Mi Manga escribe la editorial al final.
    const parts = site === MANGA ? p.name.split(/\s+(?:&#8211;|–|-)\s+/) : [p.name], terms = (name: string) => (p.attributes ?? []).filter(a => plain(a.name).startsWith(name)).flatMap(a => a.terms ?? []).map(t => t.name), text = p.description ?? '';
    const groups = (p.categories ?? []).map(c => c.name), name = comicName(parts.length > 1 ? parts.slice(0, -1).join(' – ') : p.name);
    info.title = name.title; info.publisher ||= name.publisher || (groups.find(g => HOUSE.test(' ' + g)) ?? '');
    info.author = terms('autor').join(', '); info.genre = [...terms('tipo'), ...terms('demografia'), ...terms('genero')].filter((x, i, all) => all.indexOf(x) === i).join(', ');
    info.genre = comicGenre(info.genre, [info.title, info.publisher, ...groups].join(' '));
    info.pages = text.match(/p[áa]ginas:\D{0,25}(\d{2,4})/i)?.[1] ?? ''; info.synopsis = text.split(/<p[^>]*dmm-ficha/)[0];
  }
  return { url: p.permalink, isbn: isbnIn(p.sku ?? ''), info, offers: price ? [{ condition: 'new', price, list: list && list > price ? list : null, stock: p.is_in_stock }] : [] };
}
const HOUSE = /\s(?:[-–]\s+)?((?:ivrea|panini|norma|planeta|milky way|ecc|ovni ?(?:press|manga)?|kamite|distrito manga|arechi|fandogamia|tomodomo|kitsune|utop[ií]a|pop ?fiction)(?:\s+(?:manga|c[oó]mics?|editorial|ediciones|argentina|espa[ñn]a|m[eé]xico|latam|chile))*)$/i;
/** «Manga Berserk 29 Panini Argentina» o «Berserk N.2 | Panini México»: separa la editorial, y quita el rótulo y los ceros del tomo. */
export function comicName(name: string): { title: string; publisher: string } {
  const [first, second = ''] = name.replace(/&#8211;/g, '–').split(/\s+\|\s+/), text = first.trim().replace(/^(?:manga|c[oó]mic)\s+(?=\S)/i, ''), house = text.match(HOUSE);
  return { title: (house ? text.slice(0, house.index) : text).trim().replace(/([ #])0+(\d+)$/, '$1$2'), publisher: house?.[1] ?? (HOUSE.test(' ' + second) ? second.trim() : '') };
}
const comicGenre = (genre: string, clues: string) => /manga|c[oó]mic/i.test(genre) ? genre : [/manga|ivrea|sh[oō]nen|seinen|shoujo|josei/i.test(clues) ? 'Manga' : 'Cómic', genre].filter(Boolean).join(', ');
/** Ediciones en otro idioma, que algunas tiendas mezclan con las que están en español. */
const FOREIGN = /\|.*(?:japon|ingl[eé]s|corean|chin[oa]|franc[eé]s|italian|alem[aá]n|portugu)/i;
async function comicPage(url: string): Promise<Reading> {
  const r = await page(url, true), info = r.info!, name = comicName(info.title);
  return { ...r, info: { ...info, ...name, publisher: info.publisher || name.publisher, genre: comicGenre(info.genre, [name.title, info.publisher, name.publisher].join(' ')) } };
}
interface Suggestion { title: string; handle: string; price: string; compare_at_price_max?: string; available: boolean; vendor?: string; type?: string; image?: string; body?: string }
/** Sugerencias del buscador de Shopify: hasta diez productos con precio, stock y editorial. */
async function suggest(site: string, text: string): Promise<Reading[]> {
  const list = (JSON.parse(await get(`${site}/search/suggest.json?q=${encodeURIComponent(text)}&resources[type]=product&resources[limit]=10`)) as { resources?: { results?: { products?: Suggestion[] } } }).resources?.results?.products ?? [];
  return list.filter(p => !p.type || /manga|c[oó]mic|libro|novela/i.test(p.type)).map(p => {
    const name = comicName(p.title), price = pesos(p.price), before = pesos(p.compare_at_price_max), own = slugOf(p.vendor ?? '').replaceAll('-', ''), vendor = own && site.includes(own) ? '' : p.vendor ?? '';
    // «Manga Berserk 29 Panini Argentina», de «Panini»: el título es más preciso.
    const publisher = name.publisher.length > vendor.length ? name.publisher : vendor;
    return {
      url: `${site}/products/${p.handle}`, isbn: isbnIn(p.body ?? ''), offers: price ? [{ condition: 'new' as const, price, list: before && before > price ? before : null, stock: p.available }] : [],
      info: { title: name.title, author: '', publisher, year: '', pages: '', format: '', genre: comicGenre(p.type ?? '', name.title + ' ' + publisher), synopsis: p.body ?? '', cover: https(p.image) },
    };
  });
}
async function woo(site: string, query: string, full = false): Promise<Reading> {
  const [p] = await products(site, query);
  if (!p) return { url: null, isbn: null, offers: [] };
  const reading = fromProduct(p, site);
  if (!reading.offers.length && p.is_in_stock && !full) throw new Notice('La tienda no publica el precio de este libro.');
  return reading;
}
/** Ficha de producto que publica sus datos con schema.org, como hacen casi todas las tiendas. */
async function page(url: string, full = false): Promise<Reading> {
  const html = await get(url), found = parseProduct(html), info = full ? parseInfo(html) : undefined, isbn = found?.isbn ?? isbnIn(url) ?? isbnFrom(factsOf(html).get('isbn'));
  if (!found && !info?.title) throw new Notice(`No encontré ${full ? 'los datos del libro' : 'el precio'} en esa página. Revisa que el enlace sea de la ficha del libro.`);
  return { url, offers: found?.offers ?? [], isbn, info };
}
/** Bloques de datos schema.org de una página. */
function schema(html: string): Json[] {
  const nodes: Json[] = [];
  const walk = (x: unknown): void => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { nodes.push(x as Json); walk((x as Json)['@graph']); } };
  for (const [, code] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(code)); } catch { /* bloque mal escrito: se ignora */ } }
  return nodes.filter(n => [n['@type']].flat().some(t => t === 'Product' || t === 'Book'));
}
const metaOf = (html: string) => (name: string): string | undefined => {
  const tag = html.match(new RegExp(`<[^>]+(?:property|itemprop|name)=["']${name}["'][^>]*>`, 'i'))?.[0];
  return tag?.match(/(?:content|href)=(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean);
};
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/ +/g, ' ').trim();
const https = (url: unknown) => { const s = String(url ?? '').replace(/^http:/, 'https:').replace(/^\/\//, 'https://'); return s.startsWith('https://') ? s : null; };
/** Busca cada dato por los nombres que suelen usar las librerías. */
function fromFacts(facts: Map<string, string>): Omit<Info, 'title' | 'synopsis' | 'cover'> {
  const pick = (...names: string[]) => { for (const n of names) for (const [k, v] of facts) if (v && (k === n || k.startsWith(n + ' '))) return v; return ''; };
  return {
    author: pick('autor', 'autores', 'autor es'), publisher: pick('editorial', 'sello', 'marca'), year: pick('ano', 'ano edicion', 'ano de edicion', 'fecha de publicacion', 'fecha publicacion', 'fecha de edicion'),
    pages: pick('numero paginas', 'numero de paginas', 'n paginas', 'n de paginas', 'paginas'), format: pick('encuadernacion', 'tapa', 'formato'), genre: pick('tema', 'genero', 'materia', 'categoria'),
  };
}
/** Características del libro, en las formas en que las escriben las tiendas. */
function factsOf(html: string): Map<string, string> {
  const body = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ''), facts = new Map<string, string>();
  const clean = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const add = (name: string, value: string) => { const k = plain(clean(name)), v = clean(value); if (k && v && v.length < 200 && !facts.has(k)) facts.set(k, v); };
  for (const m of body.matchAll(/id="metadata-([^"]+)"[^>]*>([\s\S]*?)<\/div>/gi)) add(m[1], m[2]);
  for (const m of body.matchAll(/<t[hd][^>]*>([^<]{2,40})<\/t[hd]>\s*<td[^>]*>([\s\S]*?)<\/td>/gi)) add(m[1], m[2]);
  for (const m of body.matchAll(/<dt[^>]*>([\s\S]{2,80}?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi)) add(m[1], m[2]);
  for (const m of body.matchAll(/<(span|strong|b)\b[^>]*>([^<:]{2,30}):\s*<\/\1>([\s\S]{1,200}?)<(?:br|\/p|\/li)\b/gi)) add(m[2], m[3]);
  for (const m of body.matchAll(/>\s*(Autor|Autores|Editorial|Tema|N[°º] p[áa]ginas|Encuadernaci[óo]n|A[ñn]o|ISBN)\s*<br\s*\/?>\s*([^<]{1,120})/gi)) add(m[1], m[2]);
  return facts;
}
/** «Libro Rayuela De Julio Cortázar» a «Rayuela», si lo que sigue al último «de» es su autor. */
function bookName(name: string, author: string): string {
  const [, title, rest] = name.match(/^Libro\s+(.+)\s+de\s+(.+?)$/i) ?? [], known = plain(author).split(' ').filter(w => w.length > 3);
  return title && known.some(w => plain(rest).split(' ').includes(w)) ? title : name;
}
/** Datos bibliográficos de una ficha: schema.org primero, y las características para lo que falte. */
export function parseInfo(html: string): Info {
  const facts = factsOf(html), meta = metaOf(html);
  const p = schema(html)[0] ?? {}, text = (x: unknown): string => Array.isArray(x) ? x.map(text).filter(Boolean).join(', ') : x && typeof x === 'object' ? String((x as Json).name ?? (x as Json).url ?? '') : String(x ?? '');
  const f = fromFacts(facts), image = [p.image].flat()[0];
  const author = text(p.author) || f.author;
  return {
    title: bookName(text(p.name) || (meta('og:title') ?? ''), author), author, publisher: text(p.publisher) || f.publisher || text(p.brand), year: f.year || text(p.datePublished),
    pages: text(p.numberOfPages) || f.pages, format: f.format || text(p.bookFormat), genre: f.genre || text(p.genre), synopsis: text(p.description) || (meta('og:description') ?? ''), cover: https(text(image) || meta('og:image')),
  };
}
export function parseProduct(html: string): Omit<Reading, 'url'> | null {
  const product = schema(html).find(n => n.offers), meta = metaOf(html), soldOut = /class="\s*price\s[^"]*sold-out/.test(html.match(/class="\s*price\s[^"]*"/)?.[0] ?? '');
  const stock = (text: unknown) => /InStock|LimitedAvailability|PreOrder|BackOrder|OnlineOnly/i.test(String(text)) ? true : /OutOfStock|SoldOut|Discontinued/i.test(String(text)) ? false : null;
  const raw: Json[] = product ? [product.offers].flat() as Json[] : meta('product:price:amount') || meta('price')
    ? [{ price: meta('product:price:amount') ?? meta('price'), priceCurrency: meta('product:price:currency') ?? meta('priceCurrency'), availability: meta('product:availability') ?? meta('availability') }] : [];
  if (!raw.length) return null;
  const best = new Map<string, Price>();
  for (const o of raw) {
    const price = pesos(o.price ?? o.lowPrice);
    if (!price || (o.priceCurrency && o.priceCurrency !== 'CLP')) continue;
    const offer: Price = { condition: /Used|Refurbished/i.test(String(o.itemCondition ?? product?.itemCondition)) ? 'used' : 'new', price, list: null, stock: soldOut ? false : stock(o.availability) }, old = best.get(offer.condition);
    if (!old || (old.stock === false && offer.stock !== false) || (old.stock === offer.stock && price < old.price)) best.set(offer.condition, offer);
  }
  if (!best.size && !raw.some(o => stock(o.availability) === false)) return null;
  return { isbn: isbnIn(String(product?.isbn ?? product?.gtin13 ?? product?.sku ?? '')), offers: [...best.values()] };
}

/* ---------- Consultas respetuosas ---------- */
const rules = new Map<string, Promise<string>>(), last = new Map<string, number>();
/** robots.txt: entre las reglas que coinciden gana la más larga; en empate, la que permite. */
export function allowed(robots: string, path: string): boolean {
  let mine = false, header = false, best = -1, ok = true;
  for (const line of robots.split(/\r?\n/)) {
    const [, key, value] = line.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    if (!key) continue;
    const k = key.toLowerCase();
    if (k === 'user-agent') { if (!header) mine = false; header = true; if (value === '*' || value.toLowerCase() === 'arcanum') mine = true; continue; }
    header = false;
    if (!mine || !value || (k !== 'allow' && k !== 'disallow')) continue;
    const pattern = new RegExp('^' + value.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$'));
    if (pattern.test(path) && (value.length > best || (value.length === best && k === 'allow'))) { best = value.length; ok = k === 'allow'; }
  }
  return ok;
}
async function get(url: string): Promise<string> {
  const u = new URL(url), ask = (target: string) => fetch(target, { headers: { 'User-Agent': AGENT, 'Accept-Language': 'es-CL' }, signal: AbortSignal.timeout(20_000) });
  if (!rules.has(u.host)) rules.set(u.host, ask(`${u.origin}/robots.txt`).then(r => {
    if (r.ok) return r.text();
    if (r.status === 404 || r.status === 410) return '';
    throw new Notice('No pude leer las reglas de la tienda, así que no la consulté.');
  }));
  let robots: string;
  try { robots = await rules.get(u.host)!; } catch (error) { rules.delete(u.host); throw error; }
  if (!allowed(robots, u.pathname + u.search)) throw new Notice('La tienda no permite leer esa página de forma automática. Puedes anotar el precio a mano.');
  const wait = (last.get(u.host) ?? 0) + (PAUSE && Math.max(PAUSE, Object.values(STORES).find(s => s.hosts.includes(u.host))?.pause ?? 0)) - Date.now();
  if (wait > 0) await new Promise(done => setTimeout(done, wait));
  last.set(u.host, Date.now());
  const r = await ask(url);
  if (r.status === 429) throw new Blocked('La tienda pidió esperar. Intenta de nuevo en un par de minutos.');
  if (r.status === 403) throw new Blocked('La tienda rechazó la consulta. Se intentará otro día.');
  if (r.status === 404 || r.status === 410) throw new Notice('Esa página ya no existe en la tienda.');
  if (!r.ok) throw new Notice(`La tienda respondió con un error (${r.status}).`);
  if (new URL(r.url || url).host.replace(/^www\./, '') !== u.host.replace(/^www\./, '')) throw new Notice('El enlace lleva a otro sitio.');
  return r.text();
}
/** La tienda pide detenerse: no se le consulta más en esta vuelta. */
class Blocked extends Notice {}
const words = (error: unknown) => error instanceof Notice ? error.message : 'La tienda no respondió.';

/* ---------- Base de datos ---------- */
type Rpc = <T>(name: string, args: Json) => Promise<T>;
const database = (authorization: string, apikey: string): Rpc => async (name, args) => {
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', headers: { Authorization: authorization, apikey, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${name}: ${text}`);
  return text ? JSON.parse(text) : null;
};
function serverKey(): string {
  const old = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (old) return old;
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
  return keys.default ?? Object.values(keys)[0] ?? '';
}
/** Acceso para la cuenta dueña o para la tarea diaria; null para cualquier otra persona. */
async function access(request: Request): Promise<{ rpc: Rpc; daily: boolean } | null> {
  const token = request.headers.get('x-arcanum-cron');
  if (token) { const key = serverKey(), rpc = database(`Bearer ${key}`, key); return await rpc<boolean>('is_cron_token', { p_token: token }) ? { rpc, daily: true } : null; }
  const authorization = request.headers.get('Authorization'), apikey = request.headers.get('apikey');
  if (!authorization || !apikey) return null;
  const rpc = database(authorization, apikey);
  return await rpc<boolean>('is_owner', {}).catch(() => false) ? { rpc, daily: false } : null;
}

async function refresh(rpc: Rpc, book: string | null, minutes: number) {
  const end = Date.now() + BUDGET, started = new Date().toISOString(), targets = await rpc<Target[]>('price_targets', { p_book: book, p_minutes: minutes });
  const failed: string[] = [];
  let saved = 0, checked = 0;
  await Promise.all(Object.entries(Object.groupBy(targets, t => t.slug)).map(async ([slug, list]) => {
    let updated = 0, problem: string | null = null;
    for (const t of list!) {
      if (Date.now() > end || !STORES[slug]) break;
      let reading: Reading = { url: t.url, isbn: null, offers: [] }, error: string | null = null, stop = false;
      try { reading = await STORES[slug].read(t.url, t.isbn); } catch (e) { error = problem = words(e); stop = e instanceof Blocked; }
      updated += await rpc<number>('record_prices', { p_edition: t.edition, p_store: t.store, p_url: reading.url ?? t.url, p_offers: reading.offers, p_error: error });
      checked++;
      if (stop) break;
    }
    saved += updated;
    if (problem) failed.push(slug);
    await rpc('log_sync', { p_store: list![0].store, p_started: started, p_updated: updated, p_error: problem });
  }));
  return { saved, checked, pending: Math.max(0, targets.length - checked), failed };
}

/** Lee el precio de un enlace y comprueba que sea de la edición indicada. Lo guarda la aplicación. */
async function link(isbn: string | null, text: string) {
  let u: URL;
  try { u = new URL(text.trim()); } catch { throw new Notice('Eso no parece un enlace. Copia la dirección completa desde el navegador.'); }
  const slug = Object.keys(STORES).find(s => STORES[s].hosts.includes(u.hostname));
  if (!slug) throw new Notice('Esa librería no se puede leer automáticamente. Anota el precio a mano.');
  const url = `https://${STORES[slug].hosts[0]}${u.pathname}`, reading = await STORES[slug].read(url, isbn);
  if (reading.isbn && isbn && reading.isbn !== isbn) throw new Notice(`Ese enlace es de otra edición, con ISBN ${reading.isbn}.`);
  if (!reading.offers.length) throw new Notice('La tienda no tiene ese libro a la venta ahora.');
  return { slug, url: reading.url ?? url, offers: reading.offers, title: reading.info?.title };
}

const slugOf = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Libros de una página de resultados cuya dirección contiene el título completo y, si se pide, el número de tomo. Se lee solo esa página: estas tiendas piden un minuto antes de otra consulta. */
export function results(html: string, origin: string, title: string, volume: number | null = null): Reading[] {
  const found = new Map<string, Reading>(), wanted = slugOf(title), text = (t = '') => t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [card] of html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1\s*>/gi, '').matchAll(/<li\b(?:(?!<li\b)[\s\S])*?<\/li>/gi)) {
    const path = card.match(/href="(\/products\/[^"?#]+)/)?.[1], image = card.match(/<img\b[^>]*\ssrc="([^"]+)"/)?.[1].replaceAll('&amp;', '&');
    const [, after] = `-${slugOf(path ?? '')}-`.split(`-${wanted}-`, 2);
    if (!path || after === undefined || (volume !== null && !after.split('-').some(x => /^\d{1,4}$/.test(x) && Number(x) === volume))) continue;
    const amounts = [...text(card).matchAll(/\$\s?(\d[\d.,]*\d)/g)].flatMap(m => pesos(m[1]) ?? []), price = Math.min(...amounts), list = Math.max(...amounts);
    if (!amounts.length) continue;
    // Contrapunto separa el autor; Ditelibros escribe «Libro Título De Autor - Editorial».
    let name = card.match(/\salt="([^"]+)"/)?.[1] ?? text(card.match(/<h3[\s\S]*?<\/h3>/)?.[0]), author = text(card.match(/caption-with-letter-spacing"[^>]*>([^<]*)</)?.[1]), publisher = '';
    const whole = author ? null : name.match(/^Libro\s+(.+?)(?:\s+-\s+([^-]+))?$/i);
    if (whole) {
      name = whole[1]; publisher = whole[2] ?? '';
      const cuts = [...name.matchAll(/\s+de\s+/gi)], cut = cuts.find(c => slugOf(name.slice(0, c.index)) === wanted || (volume !== null && slugOf(name.slice(0, c.index)).startsWith(`${wanted}-`))) ?? cuts.at(-1);
      if (cut) { author = name.slice(cut.index + cut[0].length); name = name.slice(0, cut.index); }
    }
    found.set(path, {
      url: origin + path, isbn: `${path} ${image}`.match(/(?<!\d)97[89]\d{10}(?!\d)/)?.[0] ?? null,
      info: { title: name, author, publisher, year: '', pages: '', format: '', genre: '', synopsis: '', cover: https(image) },
      offers: [{ condition: 'new', price, list: list > price ? list : null, stock: !/class="[^"]*(?:price--sold-out|\ssold-out[\s"])/.test(card) }],
    });
  }
  return [...found.values()];
}
/** Dame Mi Manga escribe «Berserk 02». */
const twoDigits = (s: string) => s.trim().replace(/ (\d)$/, ' 0$1');
/** Mangas y cómics de Dame Mi Manga, para agregarlos. Lo que no tiene ISBN son figuras y packs. */
async function comics(text: string, isbn: string | null, page: number) {
  const list = await products(MANGA, isbn ? `sku=${isbn}` : `search=${encodeURIComponent(twoDigits(text.slice(0, 100)))}&per_page=20&page=${page}`);
  return { items: list.map(p => ({ ...fromProduct(p, MANGA), store: 'damemimanga' })).filter(r => r.isbn), more: !isbn && list.length === 20 };
}
/** Busca un libro en las tiendas que permiten hacerlo: catálogo público o página de resultados. Con `only`, solo en esas. */
async function find(title: string, isbns: string[], volume: number | null, comics: boolean, only: string[] | null = null) {
  const asked = (store: string) => !only || only.includes(store);
  const query = [title.trim().slice(0, 100), volume].filter(x => x !== null).join(' ');
  const sites = { feria: 'https://feriachilenadellibro.cl', catalonia: 'https://www.catalonia.cl' }, failed: string[] = [], items: (Reading & { store: string })[] = [];
  await Promise.all(Object.entries(sites).filter(([s]) => asked(s)).map(async ([store, site]) => {
    try {
      const lists = [await products(site, `search=${encodeURIComponent(query)}&per_page=30`)];
      const missing = isbns.filter(i => /^97[89]\d{10}$/.test(i) && !lists[0].some(p => p.sku === i)).slice(0, 5);
      for (const isbn of missing) lists.push(await products(site, `sku=${isbn}`));
      const urls = new Set<string>();
      for (const p of lists.flat()) if (p.is_in_stock && !urls.has(p.permalink)) { urls.add(p.permalink); const reading = fromProduct(p, site); if (reading.offers.length) items.push({ ...reading, store }); }
    } catch (error) { console.error(store, error); failed.push(store); }
  }).concat(Object.keys(STORES).filter(s => STORES[s].search && asked(s)).map(async store => {
    try {
      const origin = `https://${STORES[store].hosts[0]}`;
      for (const reading of results(await get(origin + STORES[store].search!(query)), origin, title, volume)) if (reading.offers.some(o => o.stock !== false)) items.push({ ...reading, store });
    } catch (error) { console.error(store, error); failed.push(store); }
  }), comics ? Object.entries(STORES).filter(([slug, s]) => s.comics && asked(slug)).map(async ([store, s]) => {
    try {
      const site = siteOf(s.hosts[0]), text = s.zeros ? twoDigits(query) : query;
      let list: Reading[];
      if (s.comics === 'shopify') list = await suggest(site, text);
      else {
        const found = await products(site, `search=${encodeURIComponent(text)}&per_page=40`);
        for (const isbn of s.blind ? [] : isbns.filter(i => /^97[89]\d{10}$/.test(i) && !found.some(p => p.sku === i)).slice(0, 3)) found.push(...await products(site, `sku=${isbn}`));
        list = found.filter(p => p.is_in_stock && !FOREIGN.test(p.name)).map(p => fromProduct(p, site));
      }
      const seen = new Set<string>();
      for (const r of list) if (r.offers.some(o => o.stock !== false) && !seen.has(r.url!)) { seen.add(r.url!); items.push({ ...r, info: { ...r.info!, synopsis: '' }, store }); }
    } catch (error) { console.error(store, error); failed.push(store); }
  }) : []));
  return { items, failed };
}

/** Datos y precio de la página pegada, para agregar un libro sin escribirlo. */
async function book(text: string) {
  let u: URL;
  try { u = new URL(text.trim()); } catch { throw new Notice('Eso no parece un enlace.'); }
  const slug = Object.keys(STORES).find(s => STORES[s].hosts.includes(u.hostname));
  if (!slug) throw new Notice('Esa librería no permite leer sus páginas automáticamente.');
  const url = `https://${STORES[slug].hosts[0]}${u.pathname}`, reading = await STORES[slug].read(url, isbnIn(url), true);
  if (!reading.info?.title) throw new Notice('No encontré ese libro en la tienda.');
  return { ...reading, store: slug, url: reading.url ?? url };
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const who = await access(request);
    if (!who) return send({ error: 'No autorizado' }, 403);
    const body = await request.json() as { action?: string; book?: string; isbn?: string; url?: string; title?: string; volume?: number | null; isbns?: string[]; comics?: boolean; page?: number; stores?: string[] };
    if (who.daily) return send(await refresh(who.rpc, null, 20 * 60));
    if (body.action === 'refresh') return send(await refresh(who.rpc, body.book ?? null, 30));
    if (body.action === 'link' && body.url) return send(await link(body.isbn ?? null, body.url));
    // «search» es «find» por grupos de tiendas, para mostrar cada grupo apenas responde.
    if ((body.action === 'find' || (body.action === 'search' && Array.isArray(body.stores))) && typeof body.title === 'string' && body.title.trim().length >= 2) return send(await find(body.title, Array.isArray(body.isbns) ? body.isbns.map(String) : [], Number.isInteger(body.volume) ? body.volume! : null, body.comics === true, body.action === 'search' ? body.stores!.map(String) : null));
    if (body.action === 'comics' && typeof body.title === 'string' && body.title.trim().length >= 2) return send(await comics(body.title.trim(), body.isbn && isbnIn(body.isbn), Math.min(10, Math.max(1, Math.trunc(Number(body.page)) || 1))));
    if (body.action === 'book' && body.url) return send(await book(body.url));
    return send({ error: 'Falta indicar qué hacer' }, 400);
  } catch (error) {
    if (error instanceof Notice) return send({ error: error.message }, 422);
    console.error(error);
    return send({ error: 'No se pudieron consultar los precios' }, 500);
  }
});
