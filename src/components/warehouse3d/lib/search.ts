export interface SearchProduct { id: string; code: string; name: string; barcodes: string[] }
export interface SearchLocation { code: string }
export type SearchHit = { kind: 'location'; code: string; score: number } | { kind: 'product'; id: string; score: number };

export const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const tokens = (s: string) => normalize(s).split(/[\s,;/]+/).filter(Boolean);

function within1(a: string, b: string): boolean {
  if (a.length === b.length) { const d = [...a].map((ch, i) => ch !== b[i] ? i : -1).filter(i => i >= 0); if (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]) return true; }
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
/** Strips a "-C2" coli suffix from scanned labels. */
export const stripColiSuffix = (code: string) => code.replace(/-C\d+$/i, '');

export function search(query: string, products: SearchProduct[], locations: SearchLocation[], limit = 12): SearchHit[] {
  const q = normalize(query);
  if (!q) return [];
  const qt = tokens(query);
  const hits: SearchHit[] = [];
  for (const l of locations) {
    const c = normalize(l.code);
    if (c === q) hits.push({ kind: 'location', code: l.code, score: 1000 });
    else if (c.startsWith(q) && q.length >= 1 && /^[a-z]{1,4}-?\d*$/.test(q)) hits.push({ kind: 'location', code: l.code, score: 700 });
  }
  const qc = normalize(stripColiSuffix(query));
  for (const p of products) {
    const code = normalize(p.code);
    const name = normalize(p.name);
    const nameTokens = tokens(p.name);
    let score = 0;
    if (code === qc || p.barcodes.some(b => normalize(b) === q)) score = 900;
    else if (code.startsWith(qc) && qc.length >= 3) score = 600;
    else if (qt.every(t => name.includes(t) || code.includes(t))) score = 400 - nameTokens.length;
    else if (qt.every(t => name.includes(t) || code.includes(t) || (t.length >= 5 && nameTokens.some(n => within1(t, n))))) score = 200;
    if (score) hits.push({ kind: 'product', id: p.id, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
