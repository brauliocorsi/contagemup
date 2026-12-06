/** Stock rules mirroring sync_product_stock: units = all colis outside quarantine; sets = min over colis 1..N. */
export interface CountRow { id: string; product_id: string; colis_number: number; quantity: number; location: string | null }
export interface ProductStock { units: number; sets: number; orphans: number; perColi: Record<number, number> }

export function effectiveColis(totalColis: number, categoryColisNames?: unknown[] | null): number {
  return Math.max(1, totalColis || 1, Array.isArray(categoryColisNames) ? categoryColisNames.length : 0);
}

export function productStock(rows: CountRow[], n: number, isQuarantine: (loc: string | null) => boolean): ProductStock {
  const perColi: Record<number, number> = {};
  let units = 0;
  for (const r of rows) {
    if (isQuarantine(r.location)) continue;
    perColi[r.colis_number] = (perColi[r.colis_number] ?? 0) + r.quantity;
    units += r.quantity;
  }
  let sets: number;
  if (n <= 1) sets = units;
  else { sets = Infinity; for (let c = 1; c <= n; c++) sets = Math.min(sets, perColi[c] ?? 0); }
  sets = Math.max(0, sets);
  return { units, sets, orphans: units - sets * Math.max(1, n), perColi };
}

/** Complete sets available inside one location (min over colis present there). */
export function setsAtLocation(rows: CountRow[], n: number, location: string): number {
  const here = rows.filter(r => (r.location ?? '') === location);
  return productStock(here, n, () => false).sets;
}
