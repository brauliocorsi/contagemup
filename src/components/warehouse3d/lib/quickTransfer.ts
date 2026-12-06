import type { CountRow } from './stockMath';
export interface TransferItem { count_id: string; quantity: number; location: string }
/** Moves `sets` complete sets: one unit of each coli 1..n taken from rows at `from` (largest rows first). */
export function buildSetTransfer(rows: CountRow[], n: number, from: string, to: string, sets: number): TransferItem[] {
  const dest = to.trim().toUpperCase();
  if (!dest) throw new Error('Indique a localização destino.');
  if (dest === from.toUpperCase()) throw new Error('O destino é igual à origem.');
  if (!Number.isInteger(sets) || sets < 1) throw new Error('Quantidade inválida.');
  const items: TransferItem[] = [];
  for (let c = 1; c <= Math.max(1, n); c++) {
    let need = sets;
    const here = rows.filter(r => r.colis_number === c && (r.location ?? '') === from && r.quantity > 0).sort((a, b) => b.quantity - a.quantity);
    for (const r of here) { if (!need) break; const q = Math.min(need, r.quantity); items.push({ count_id: r.id, quantity: q, location: dest }); need -= q; }
    if (need > 0) throw new Error(`Só há ${sets - need} do coli ${c} nesta localização.`);
  }
  return items;
}
