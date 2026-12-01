import { describe, it, expect } from 'vitest';
import { createHandler } from '../../supabase/functions/export-stock/handler';

const item = (code: string) => ({ code, barcode: null, name: code, current_stock: 1, damaged_stock: 0, total_colis: 1, updated_at: 'x', locations: [], last_entry_at: null });
const h = (hasMore: boolean, key: string | undefined = 'k') => createHandler({}, {
  expectedKey: () => key,
  fetchPage: async (limit) => ({ items: Array.from({ length: Math.min(limit, 2) }, (_, i) => item(String(i))), hasMore }),
});
const get = (q = '', headers: Record<string, string> = { 'x-api-key': 'k' }, method = 'GET') =>
  new Request(`http://x/export-stock${q}`, { method, headers });

describe('export-stock', () => {
  it('401 sem chave', async () => expect((await h(false)(get('', {}))).status).toBe(401));
  it('401 com chave errada', async () => expect((await h(false)(get('', { 'x-api-key': 'z' }))).status).toBe(401));
  it('401 se segredo não configurado', async () => expect((await h(false, undefined)(get('', { 'x-api-key': '' }))).status).toBe(401));
  it('rejeita escrita', async () => expect((await h(false)(get('', { 'x-api-key': 'k' }, 'POST'))).status).toBe(405));
  it('limit acima de 1000 dá 400', async () => expect((await h(false)(get('?limit=1001'))).status).toBe(400));
  it('next_offset avança quando há mais', async () => {
    const b = await (await h(true)(get('?limit=2&offset=4'))).json();
    expect(b.next_offset).toBe(6);
  });
  it('next_offset null no fim', async () => {
    const b = await (await h(false)(get('?limit=2'))).json();
    expect(b.next_offset).toBeNull();
  });
});
