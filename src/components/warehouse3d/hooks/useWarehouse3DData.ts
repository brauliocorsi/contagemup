import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useWarehouseMap } from '@/hooks/useWarehouseMap';
import { useActiveSession } from '@/hooks/useActiveSession';
import { isQuarantineLocation } from '@/lib/counting/colis';
import { buildWarehouseLayout, WAREHOUSE } from '../warehouseLayout';
import { effectiveColis, productStock, setsAtLocation, type CountRow } from '../lib/stockMath';
import { idleDays } from '../lib/idleDays';
import type { CellProduct, CellVisual, ProductIndex, Warehouse3DData, ZoneVisual } from '../types';

/** Reads past the 1000-row backend limit without stopping at the first page. */
async function fetchAll<T>(run: (from: number, to: number) => Promise<{ data: T[] | null; error: unknown }>, pageSize = 1000): Promise<T[]> {
  const out: T[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await run(from, from + pageSize - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

const asPromise = <T,>(query: unknown) => query as Promise<{ data: T[] | null; error: unknown }>;

interface ProductRow {
  id: string;
  code: string | null;
  name: string | null;
  total_colis: number | null;
  min_stock: number | null;
  barcode: string | null;
  category: string | null;
}
interface CategoryRow { name: string; colis_names: unknown }
interface BarcodeRow { product_id: string; barcode: string }
interface MovementRow { product_id: string; last_exit: string | null; last_entry: string | null }
interface CountRead { id: string; product_id: string; colis_number: number | null; quantity: number | null; location: string | null }

export const WAREHOUSE3D_KEYS = {
  counts: ['warehouse3d-counts'],
  products: ['warehouse3d-products'],
  categories: ['warehouse3d-categories'],
  barcodes: ['warehouse3d-barcodes'],
  movements: ['warehouse3d-movement-dates'],
};

export function useWarehouse3DData(sessionId?: string): Warehouse3DData {
  const queryClient = useQueryClient();
  const { activeSession } = useActiveSession();
  const session = sessionId ?? activeSession?.id;
  const { aisles, levels, locations, isLoading: mapLoading } = useWarehouseMap(session);

  const countsQ = useQuery({
    queryKey: [...WAREHOUSE3D_KEYS.counts, session],
    queryFn: () =>
      fetchAll<CountRead>((from, to) => {
        let query = supabase
          .from('counts')
          .select('id, product_id, colis_number, quantity, location')
          .order('id', { ascending: true })
          .range(from, to);
        if (session) query = query.or(`session_id.eq.${session},session_id.is.null`);
        return asPromise<CountRead>(query);
      }),
  });

  const productsQ = useQuery({
    queryKey: WAREHOUSE3D_KEYS.products,
    queryFn: () =>
      fetchAll<ProductRow>((from, to) =>
        asPromise<ProductRow>(
          supabase
            .from('products')
            .select('id, code, name, total_colis, min_stock, barcode, category')
            .order('id', { ascending: true })
            .range(from, to),
        ),
      ),
  });

  const categoriesQ = useQuery({
    queryKey: WAREHOUSE3D_KEYS.categories,
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('name, colis_names');
      if (error) throw error;
      return (data ?? []) as CategoryRow[];
    },
  });

  const barcodesQ = useQuery({
    queryKey: WAREHOUSE3D_KEYS.barcodes,
    queryFn: () =>
      fetchAll<BarcodeRow>((from, to) =>
        asPromise<BarcodeRow>(
          supabase.from('product_barcodes').select('product_id, barcode').order('id', { ascending: true }).range(from, to),
        ),
      ),
  });

  const movementsQ = useQuery({
    queryKey: WAREHOUSE3D_KEYS.movements,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('product_movement_dates');
      if (error) throw error;
      return (data ?? []) as MovementRow[];
    },
  });

  const model = useMemo<Warehouse3DData>(() => {
    const quarantineCodes = locations.filter(l => l.location_type === 'quarantine').map(l => l.code);
    const isQuarantine = (loc: string | null) => isQuarantineLocation(loc, quarantineCodes);

    const rows: CountRow[] = (countsQ.data ?? [])
      .filter(c => c.quantity !== 0)
      .map(c => ({
        id: c.id,
        product_id: c.product_id,
        colis_number: Number(c.colis_number ?? 1),
        quantity: Number(c.quantity ?? 0),
        location: c.location ?? null,
      }));

    const layout = buildWarehouseLayout(aisles, levels, locations);

    const colisNamesByCategory = new Map<string, unknown[]>();
    for (const c of categoriesQ.data ?? []) colisNamesByCategory.set(String(c.name), Array.isArray(c.colis_names) ? c.colis_names : []);

    const barcodesByProduct = new Map<string, string[]>();
    for (const b of barcodesQ.data ?? []) {
      const list = barcodesByProduct.get(b.product_id) ?? [];
      list.push(b.barcode);
      barcodesByProduct.set(b.product_id, list);
    }
    const datesByProduct = new Map<string, MovementRow>();
    for (const m of movementsQ.data ?? []) datesByProduct.set(m.product_id, m);

    const rowsByProduct = new Map<string, CountRow[]>();
    for (const r of rows) {
      const list = rowsByProduct.get(r.product_id) ?? [];
      list.push(r);
      rowsByProduct.set(r.product_id, list);
    }

    const now = Date.now();
    const productIndex: ProductIndex[] = [];
    const itemsByLocation = new Map<string, CellProduct[]>();

    for (const p of productsQ.data ?? []) {
      const pRows = rowsByProduct.get(p.id) ?? [];
      const n = effectiveColis(p.total_colis ?? 1, colisNamesByCategory.get(String(p.category ?? '')));
      const stock = productStock(pRows, n, isQuarantine);
      const dates = datesByProduct.get(p.id);
      const idle = idleDays(dates?.last_exit ?? null, dates?.last_entry ?? null, now);
      const minStock = p.min_stock ?? 0;
      const belowMinimum = minStock > 0 && stock.units < minStock;

      const byLocation = new Map<string, CountRow[]>();
      for (const r of pRows) {
        if (isQuarantine(r.location) || !r.location || r.quantity === 0) continue;
        const list = byLocation.get(r.location) ?? [];
        list.push(r);
        byLocation.set(r.location, list);
      }

      const locationRows = [...byLocation.entries()].map(([code, list]) => ({
        code,
        sets: setsAtLocation(list, n, code),
        units: list.reduce((s, r) => s + r.quantity, 0),
        colis: [...new Set(list.map(r => r.colis_number))].sort((a, b) => a - b),
      }));

      const perColis = Array.from({ length: Math.max(1, n) }, (_, i) => i + 1).map(colis => ({
        colis,
        rows: pRows
          .filter(r => r.colis_number === colis && r.quantity > 0 && !isQuarantine(r.location))
          .map(r => ({ countId: r.id, location: r.location ?? '', quantity: r.quantity })),
      }));

      // One chip per coli: where that coli is and how much of it is there.
      const chipsByKey = new Map<string, { colis: number; location: string; quantity: number }>();
      for (const c of perColis) {
        for (const r of c.rows) {
          const key = `${c.colis}|${r.location}`;
          const prev = chipsByKey.get(key);
          if (prev) prev.quantity += r.quantity;
          else chipsByKey.set(key, { colis: c.colis, location: r.location, quantity: r.quantity });
        }
      }
      const chips = [...chipsByKey.values()].sort((a, b) => a.colis - b.colis || a.location.localeCompare(b.location));

      productIndex.push({
        id: p.id,
        code: p.code ?? '',
        name: p.name ?? '',
        barcodes: [...(p.barcode ? [p.barcode] : []), ...(barcodesByProduct.get(p.id) ?? [])],
        totalColis: n,
        minStock,
        sets: stock.sets,
        units: stock.units,
        orphans: stock.orphans,
        locations: locationRows,
        perColis,
        lastEntryAt: dates?.last_entry ?? null,
        idleDays: idle.days,
        idleBasis: idle.basis,
      });

      for (const [code, list] of byLocation) {
        const key = code.toUpperCase();
        const target = itemsByLocation.get(key) ?? [];
        target.push({
          productId: p.id,
          code: p.code ?? '',
          name: p.name ?? '',
          totalColis: n,
          sets: setsAtLocation(list, n, code),
          unitsHere: list.reduce((s, r) => s + r.quantity, 0),
          colisHere: [...new Set(list.map(r => r.colis_number))].sort((a, b) => a - b),
          chips,
          rowsHere: list.map(r => ({ countId: r.id, colis: r.colis_number, quantity: r.quantity })),
          idleDays: idle.days,
          idleBasis: idle.basis,
          belowMinimum,
          lastEntryAt: dates?.last_entry ?? null,
        });
        itemsByLocation.set(key, target);
      }
    }

    const toItems = (code: string): CellProduct[] =>
      (itemsByLocation.get(code.toUpperCase()) ?? []).sort(
        (a, b) => b.unitsHere - a.unitsHere || a.name.localeCompare(b.name, 'pt'),
      );

    const modulesByAisle = new Map<string, number>();
    for (const m of layout.modules) modulesByAisle.set(m.aisle, (modulesByAisle.get(m.aisle) ?? 0) + 1);
    const moduleIndexOf = new Map<string, number>();
    const seen = new Map<string, number>();
    const ownerOfCell = new Map<string, { id: string; index: number }>();
    for (const m of layout.modules) {
      const index = seen.get(m.aisle) ?? 0;
      seen.set(m.aisle, index + 1);
      moduleIndexOf.set(m.id, index);
      for (const c of m.cells) ownerOfCell.set(c.location.id, { id: m.id, index });
    }

    const cells: CellVisual[] = layout.cells.map(cell => {
      const items = toItems(cell.location.code);
      const idleValues = items.map(i => i.idleDays).filter((d): d is number => d != null);
      const owner = ownerOfCell.get(cell.location.id);
      const levelHeight = WAREHOUSE.levelHeight - 0.35;
      return {
        id: cell.location.id,
        code: cell.location.code,
        aisle: cell.aisle,
        level: cell.level,
        moduleIndex: owner?.index ?? 0,
        moduleCount: modulesByAisle.get(cell.aisle) ?? 1,
        position: cell.position,
        size: [WAREHOUSE.moduleWidth - WAREHOUSE.cellInset * 2, cell.level > 0 ? levelHeight : 0.5, WAREHOUSE.rackDepth - WAREHOUSE.cellInset * 2],
        occupied: items.length > 0,
        products: items.length,
        units: items.reduce((s, i) => s + i.unitsHere, 0),
        idleDays: idleValues.length ? Math.max(...idleValues) : null,
        belowMinimum: items.some(i => i.belowMinimum),
        requiresForklift: Boolean(cell.location.requiresForklift),
        color: null,
        items,
      };
    });

    const zones: ZoneVisual[] = layout.zones.map(zone => {
      const items = toItems(zone.cell.location.code);
      return {
        id: zone.cell.location.id,
        code: zone.cell.location.code,
        label: zone.cell.location.code,
        kind: zone.kind,
        position: zone.cell.position,
        size: zone.size,
        occupied: items.length > 0,
        units: items.reduce((s, i) => s + i.unitsHere, 0),
        color: null,
        items,
      };
    });

    return {
      layout,
      cells,
      zones,
      products: productIndex,
      locationCodes: locations.map(l => l.code),
      isLoading: false,
      error: null,
      refresh: () => undefined,
    };
  }, [aisles, levels, locations, countsQ.data, productsQ.data, categoriesQ.data, barcodesQ.data, movementsQ.data]);

  const isLoading = mapLoading || countsQ.isLoading || productsQ.isLoading || categoriesQ.isLoading || barcodesQ.isLoading || movementsQ.isLoading;
  const failure = countsQ.error ?? productsQ.error ?? categoriesQ.error ?? barcodesQ.error ?? movementsQ.error;

  return {
    ...model,
    isLoading,
    error: failure ? String(failure) : null,
    refresh: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouse-map-counts'] });
      queryClient.invalidateQueries({ queryKey: WAREHOUSE3D_KEYS.counts });
      queryClient.invalidateQueries({ queryKey: WAREHOUSE3D_KEYS.movements });
    },
  };
}
