import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';
import { createHandler, type ExportProduct } from './handler.ts';

const CHUNK = 200;

// deno-lint-ignore no-explicit-any
async function readAll<T>(build: (from: number, to: number) => any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

Deno.serve(createHandler(corsHeaders, {
  expectedKey: () => Deno.env.get('WMS_EXPORT_KEY'),
  fetchPage: async (limit, offset) => {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: prods, error, count } = await db.from('products')
      .select('id, code, barcode, name, current_stock, damaged_stock, total_colis, updated_at', { count: 'exact' })
      .order('code').order('id').range(offset, offset + limit - 1);
    if (error) throw error;
    // The API caps each request at 1000 rows, so use the exact total instead of fetching an extra row.
    const hasMore = offset + (prods?.length ?? 0) < (count ?? 0);
    const page = (prods ?? []).slice(0, limit);
    const locs = new Map<string, Map<string, { location: string | null; colis_number: number; quantity: number }>>();
    const lastEntry = new Map<string, string>();
    for (let i = 0; i < page.length; i += CHUNK) {
      const ids = page.slice(i, i + CHUNK).map((p) => p.id);
      const counts = await readAll<{ product_id: string; location: string | null; colis_number: number; quantity: number }>(
        (f, t) => db.from('counts').select('product_id, location, colis_number, quantity')
          .in('product_id', ids).neq('quantity', 0).order('id').range(f, t));
      for (const c of counts) {
        const m = locs.get(c.product_id) ?? new Map();
        const k = `${c.location ?? ''}|${c.colis_number}`;
        const cur = m.get(k) ?? { location: c.location, colis_number: c.colis_number, quantity: 0 };
        cur.quantity += c.quantity; m.set(k, cur); locs.set(c.product_id, m);
      }
      const moves = await readAll<{ product_id: string; created_at: string }>(
        (f, t) => db.from('stock_movements').select('product_id, created_at')
          .in('product_id', ids).eq('movement_type', 'entrada').is('reversed_at', null)
          .order('id').range(f, t));
      for (const mv of moves) {
        const prev = lastEntry.get(mv.product_id);
        if (!prev || mv.created_at > prev) lastEntry.set(mv.product_id, mv.created_at);
      }
    }
    const items: ExportProduct[] = page.map((p) => ({
      code: p.code, barcode: p.barcode, name: p.name, current_stock: p.current_stock,
      damaged_stock: p.damaged_stock, total_colis: p.total_colis, updated_at: p.updated_at,
      locations: [...(locs.get(p.id)?.values() ?? [])].filter((l) => l.quantity !== 0)
        .sort((a, b) => (a.location ?? '').localeCompare(b.location ?? '') || a.colis_number - b.colis_number),
      last_entry_at: lastEntry.get(p.id) ?? null,
    }));
    return { items, hasMore };
  },
}));
