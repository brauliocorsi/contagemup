import type { CountRow } from './stockMath';
export interface PlanMove { productId: string; from: string; to: string; sets: number; n: number }
/** Applies planned moves to a copy of the rows (simulation only, nothing is saved). */
export function simulatePlan(rows: CountRow[], moves: PlanMove[]): CountRow[] {
  const out = rows.map(r => ({ ...r }));
  for (const m of moves) {
    for (let c = 1; c <= Math.max(1, m.n); c++) {
      let need = m.sets;
      for (const r of out.filter(r => r.product_id === m.productId && r.colis_number === c && r.location === m.from)) {
        const q = Math.min(need, r.quantity); r.quantity -= q; need -= q;
        if (q) out.push({ id: `sim-${out.length}`, product_id: m.productId, colis_number: c, quantity: q, location: m.to });
        if (!need) break;
      }
    }
  }
  return out.filter(r => r.quantity !== 0);
}
