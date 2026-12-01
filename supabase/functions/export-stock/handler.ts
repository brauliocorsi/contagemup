export type ExportProduct = {
  code: string; barcode: string | null; name: string; current_stock: number;
  damaged_stock: number; total_colis: number; updated_at: string;
  locations: { location: string | null; colis_number: number; quantity: number }[];
  last_entry_at: string | null;
};
export type Deps = {
  expectedKey: () => string | undefined;
  fetchPage: (limit: number, offset: number) => Promise<{ items: ExportProduct[]; hasMore: boolean }>;
};

function safeEqual(a: string, b: string) {
  const ea = new TextEncoder().encode(a), eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

export function parsePaging(url: URL): { limit: number; offset: number } | string {
  const l = url.searchParams.get('limit'), o = url.searchParams.get('offset');
  const limit = l === null ? 1000 : Number(l);
  const offset = o === null ? 0 : Number(o);
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) return 'limit deve ser inteiro entre 1 e 1000';
  if (!Number.isInteger(offset) || offset < 0) return 'offset deve ser inteiro >= 0';
  return { limit, offset };
}

export function createHandler(cors: Record<string, string>, deps: Deps) {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    const expected = deps.expectedKey();
    const given = req.headers.get('x-api-key') ?? '';
    if (!expected || !given || !safeEqual(given, expected)) return json({ error: 'Unauthorized' }, 401);
    if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    const paging = parsePaging(new URL(req.url));
    if (typeof paging === 'string') return json({ error: paging }, 400);
    try {
      const { items, hasMore } = await deps.fetchPage(paging.limit, paging.offset);
      return json({
        limit: paging.limit, offset: paging.offset, count: items.length,
        next_offset: hasMore ? paging.offset + items.length : null, data: items,
      });
    } catch (_e) {
      return json({ error: 'Unavailable' }, 500);
    }
  };
}
