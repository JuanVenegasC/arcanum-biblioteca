// Arcanum: consulta el catálogo público de Feria Chilena del Libro.
// Su API no admite lecturas desde otras páginas web, por eso pasa por aquí. Solo responde a la cuenta dueña.
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (r: Request) => Promise<Response>): void };

const API = 'https://feriachilenadellibro.cl/wp-json/wc/store/v1/products';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const send = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

async function isOwner(request: Request): Promise<boolean> {
  const authorization = request.headers.get('Authorization') ?? '', apikey = request.headers.get('apikey') ?? '';
  if (!authorization || !apikey) return false;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/is_owner`, {
    method: 'POST', headers: { Authorization: authorization, apikey, 'Content-Type': 'application/json' }, body: '{}',
  });
  return r.ok && (await r.json()) === true;
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    if (!await isOwner(request)) return send({ error: 'No autorizado' }, 403);
    const { isbn, search, page, size } = await request.json() as Record<string, unknown>;
    const query = new URLSearchParams();
    if (typeof isbn === 'string' && /^97[89]\d{10}$/.test(isbn)) query.set('sku', isbn);
    else if (typeof search === 'string' && search.trim().length >= 3) {
      query.set('search', search.trim().slice(0, 100));
      query.set('per_page', String(Math.min(40, Math.max(1, Math.trunc(Number(size)) || 12))));
      query.set('page', String(Math.min(5, Math.max(1, Math.trunc(Number(page)) || 1))));
    } else return send({ error: 'Falta el texto o el ISBN' }, 400);

    const r = await fetch(`${API}?${query}`, { headers: { 'User-Agent': 'Arcanum/1.0 (biblioteca personal)', Accept: 'application/json' }, signal: AbortSignal.timeout(12_000) });
    if (!r.ok) return send({ error: `La tienda respondió ${r.status}` }, 502);
    const products = await r.json() as Record<string, unknown>[];
    return send(products.map(({ sku, name, description, categories, attributes }) => ({ sku, name, description, categories, attributes })));
  } catch (error) {
    console.error(error);
    return send({ error: 'La tienda no respondió' }, 502);
  }
});
