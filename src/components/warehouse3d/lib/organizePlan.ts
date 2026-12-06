import type { CountRow } from './stockMath';
import type { CellProduct, CellVisual, ZoneVisual } from '../types';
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

type VisualLocation = CellVisual | ZoneVisual;

function cloneLocation<T extends VisualLocation>(location: T): T {
  return {
    ...location,
    items: location.items.map(item => ({
      ...item,
      colisHere: [...item.colisHere],
      chips: item.chips.map(chip => ({ ...chip })),
      rowsHere: item.rowsHere.map(row => ({ ...row })),
    })),
  };
}

function recalculate(location: VisualLocation) {
  location.items = location.items.filter(item => item.unitsHere > 0);
  location.units = location.items.reduce((sum, item) => sum + item.unitsHere, 0);
  location.occupied = location.units > 0;
  if ('products' in location) location.products = location.items.length;
}

function localColis(item: CellProduct, code: string) {
  return item.chips
    .filter(chip => chip.location.toUpperCase() === code.toUpperCase() && chip.quantity > 0)
    .map(chip => chip.colis)
    .sort((a, b) => a - b);
}

/**
 * Shows pending organization moves in the 3D model without touching counts.
 * Only complete sets are moved, so the destination gains `sets × n` colis.
 */
export function simulateVisualPlan(cells: CellVisual[], zones: ZoneVisual[], moves: PlanMove[]) {
  const nextCells = cells.map(cloneLocation);
  const nextZones = zones.map(cloneLocation);
  const all: VisualLocation[] = [...nextCells, ...nextZones];

  for (const move of moves) {
    if (move.from.toUpperCase() === move.to.toUpperCase()) continue;
    const source = all.find(location => location.code.toUpperCase() === move.from.toUpperCase());
    const destination = all.find(location => location.code.toUpperCase() === move.to.toUpperCase());
    const sourceItem = source?.items.find(item => item.productId === move.productId);
    if (!source || !destination || !sourceItem) continue;

    const sets = Math.min(move.sets, sourceItem.sets);
    if (sets <= 0) continue;
    const before = { ...sourceItem, chips: sourceItem.chips.map(chip => ({ ...chip })) };
    const chips = sourceItem.chips.map(chip => ({ ...chip }));
    for (let colis = 1; colis <= Math.max(1, move.n); colis++) {
      const fromChip = chips.find(chip => chip.colis === colis && chip.location.toUpperCase() === move.from.toUpperCase());
      if (fromChip) fromChip.quantity = Math.max(0, fromChip.quantity - sets);
      let toChip = chips.find(chip => chip.colis === colis && chip.location.toUpperCase() === move.to.toUpperCase());
      if (!toChip) {
        toChip = { colis, location: destination.code, quantity: 0 };
        chips.push(toChip);
      }
      toChip.quantity += sets;
    }

    sourceItem.sets -= sets;
    sourceItem.unitsHere -= sets * Math.max(1, move.n);
    sourceItem.chips = chips.filter(chip => chip.quantity > 0);
    sourceItem.colisHere = localColis(sourceItem, source.code);

    const destinationItem = destination.items.find(item => item.productId === move.productId);
    if (destinationItem) {
      destinationItem.sets += sets;
      destinationItem.unitsHere += sets * Math.max(1, move.n);
      destinationItem.chips = chips.filter(chip => chip.quantity > 0);
      destinationItem.colisHere = localColis(destinationItem, destination.code);
    } else {
      destination.items.push({
        ...before,
        sets,
        unitsHere: sets * Math.max(1, move.n),
        colisHere: localColis({ ...before, chips }, destination.code),
        chips: chips.filter(chip => chip.quantity > 0),
        rowsHere: [],
      });
    }
    recalculate(source);
    recalculate(destination);
  }

  return { cells: nextCells, zones: nextZones };
}
