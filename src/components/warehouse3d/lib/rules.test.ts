import { describe, it, expect } from 'vitest';
import { productStock, effectiveColis, setsAtLocation } from './stockMath';
import { idleDays } from './idleDays';
import { cellColor, BELOW_MIN } from './colorModes';
import { search } from './search';
import { buildSetTransfer } from './quickTransfer';
import { simulatePlan, simulateVisualPlan } from './organizePlan';
import type { CellProduct, CellVisual } from '../types';

const r = (id: string, c: number, q: number, loc: string) => ({ id, product_id: 'p', colis_number: c, quantity: q, location: loc });
const quarantine = (l: string | null) => l === 'QUARENTENA';

describe('stock', () => {
  it('sets are the minimum across colis 1..N and quarantine is excluded', () => {
    const s = productStock([r('1', 1, 3, 'B1'), r('2', 2, 1, 'A4'), r('3', 2, 5, 'QUARENTENA')], 2, quarantine);
    expect(s).toMatchObject({ units: 4, sets: 1, orphans: 2 });
  });
  it('missing coli means zero complete sets', () => {
    expect(productStock([r('1', 1, 3, 'B1')], 3, quarantine).sets).toBe(0);
  });
  it('single-coli products: sets = units', () => {
    expect(productStock([r('1', 1, 4, 'B1')], 1, quarantine).sets).toBe(4);
  });
  it('effective colis uses the number of keys in the category JSON object', () => {
    expect(effectiveColis(2, { '1': 'Estrutura', '2': 'Colchão', '3': 'Pés' })).toBe(3);
    expect(effectiveColis(2, ['a', 'b', 'c'])).toBe(3);
    expect(effectiveColis(2, {})).toBe(2);
  });
  it('sets at one location', () => {
    expect(setsAtLocation([r('1', 1, 2, 'B1'), r('2', 2, 1, 'B1'), r('3', 2, 9, 'A1')], 2, 'B1')).toBe(1);
  });
});

describe('idle days', () => {
  const now = new Date('2026-12-06T00:00:00Z').getTime();
  it('uses last exit', () => expect(idleDays('2026-11-06T00:00:00Z', '2026-01-01', now)).toEqual({ days: 30, basis: 'saida' }));
  it('falls back to entry', () => expect(idleDays(null, '2026-12-01T00:00:00Z', now)).toEqual({ days: 5, basis: 'entrada' }));
});

describe('colors', () => {
  const base = { products: 1, units: 1, idleDays: null, belowMinimum: false };
  it('below minimum is red in every mode', () => expect(cellColor({ ...base, belowMinimum: true }, 'units', 30, 10)).toBe(BELOW_MIN));
  it('occupancy bands', () => {
    expect(cellColor(base, 'occupancy', 30, 1)).toBe('#2f9e5b');
    expect(cellColor({ ...base, products: 3 }, 'occupancy', 30, 1)).toBe('#2f6fd6');
    expect(cellColor({ ...base, products: 5 }, 'occupancy', 30, 1)).toBe('#7b3fd1');
  });
});

describe('search', () => {
  const products = [
    { id: '1', code: 'CAM00201160030326N', name: 'Armani Simples 200x160cm Pele Sintética Preta', barcodes: ['5601234'] },
    { id: '2', code: 'SOF123', name: 'Sofá Lisboa 3 lugares', barcodes: [] },
  ];
  const locs = [{ code: 'B17' }, { code: 'ZONA-S' }];
  it('exact location first', () => expect(search('b17', products, locs)[0]).toMatchObject({ kind: 'location', code: 'B17' }));
  it('measures and accents, any order', () => expect(search('preta 200x160 sintetica', products, locs)[0]).toMatchObject({ id: '1' }));
  it('one typo in long words', () => expect(search('lisbao', products, locs)[0]).toMatchObject({ id: '2' }));
  it('barcode and coli label', () => {
    expect(search('5601234', products, locs)[0]).toMatchObject({ id: '1' });
    expect(search('CAM00201160030326N-C2', products, locs)[0]).toMatchObject({ id: '1', score: 900 });
  });
});

describe('quick transfer', () => {
  const rows = [r('a', 1, 2, 'B6'), r('b', 2, 1, 'B6'), r('c', 2, 1, 'B6')];
  it('moves one unit of each coli per set', () => {
    expect(buildSetTransfer(rows, 2, 'B6', 'b4', 2)).toEqual([
      { count_id: 'a', quantity: 2, location: 'B4' },
      { count_id: 'b', quantity: 1, location: 'B4' },
      { count_id: 'c', quantity: 1, location: 'B4' },
    ]);
  });
  it('refuses more than available', () => expect(() => buildSetTransfer(rows, 2, 'B6', 'B4', 3)).toThrow());
  it('refuses same destination', () => expect(() => buildSetTransfer(rows, 2, 'B6', 'b6', 1)).toThrow());
});

describe('organize simulation', () => {
  it('moves stock without changing totals', () => {
    const out = simulatePlan([r('a', 1, 2, 'B6')], [{ productId: 'p', from: 'B6', to: 'A1', sets: 1, n: 1 }]);
    expect(out.reduce((s, x) => s + x.quantity, 0)).toBe(2);
    expect(out.find(x => x.location === 'A1')?.quantity).toBe(1);
  });

  it('shows a planned complete set at the destination without changing total units', () => {
    const item: CellProduct = {
      productId: 'p', code: 'PROD', name: 'Produto', totalColis: 2, sets: 2, unitsHere: 4,
      colisHere: [1, 2], chips: [{ colis: 1, location: 'B1', quantity: 2 }, { colis: 2, location: 'B1', quantity: 2 }],
      rowsHere: [{ countId: 'a', colis: 1, quantity: 2 }, { countId: 'b', colis: 2, quantity: 2 }],
      idleDays: null, idleBasis: 'none', belowMinimum: false, lastEntryAt: null,
    };
    const cell = (code: string, items: CellProduct[]): CellVisual => ({
      id: code, code, aisle: 'B', level: 1, moduleIndex: 0, moduleCount: 1,
      position: [0, 0, 0], size: [1, 1, 1], occupied: items.length > 0, products: items.length,
      units: items.reduce((sum, entry) => sum + entry.unitsHere, 0), idleDays: null,
      belowMinimum: false, requiresForklift: false, color: null, items,
    });
    const result = simulateVisualPlan([cell('B1', [item]), cell('B2', [])], [], [
      { productId: 'p', from: 'B1', to: 'B2', sets: 1, n: 2 },
    ]);
    expect(result.cells[0]).toMatchObject({ units: 2, products: 1 });
    expect(result.cells[0].items[0]).toMatchObject({ sets: 1, unitsHere: 2 });
    expect(result.cells[1]).toMatchObject({ units: 2, products: 1 });
    expect(result.cells[1].items[0]).toMatchObject({ sets: 1, unitsHere: 2, rowsHere: [] });
    expect(result.cells.reduce((sum, entry) => sum + entry.units, 0)).toBe(4);
  });
});
