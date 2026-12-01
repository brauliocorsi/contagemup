import type { WarehouseAisle, WarehouseLevel } from '@/hooks/useWarehouseConfig';
import type { LocationWithProducts } from '@/hooks/useWarehouseMap';

/** Metres. +X = right, +Z = entrance; racks run towards -Z. */
export const WAREHOUSE = {
  moduleWidth: 2.7, rackDepth: 1.1, levelHeight: 1.6, aisleWidth: 3.2,
  backGap: 0.3, length: 48, margin: 1.2, entranceDepth: 5, rearDepth: 5,
  auxiliaryWidth: 6, zoneWidth: 2.5, zoneDepth: 3, steelThickness: 0.065,
  shelfThickness: 0.08, cellInset: 0.16, minVolumeHeight: 0.12,
  maxVolumeHeight: 1.25, colisCapacity: 12, labelDistance: 12,
  eyeHeight: 1.7, highlightMs: 5000,
} as const;
export type Point = [number, number, number];
export interface LayoutCell { location: LocationWithProducts; position: Point; level: number; aisle: string }
export interface LayoutModule { id: string; aisle: string; position: Point; height: number; cells: LayoutCell[]; floor: boolean }
export interface LayoutZone { cell: LayoutCell; size: [number, number]; kind: 'rear' | 'entrance' | 'auxiliary' }
export interface WarehouseLayout { modules: LayoutModule[]; cells: LayoutCell[]; zones: LayoutZone[]; width: number; length: number; rackX: Record<string, number>; auxiliaryX: number }
export function buildWarehouseLayout(aisles: Pick<WarehouseAisle, 'id' | 'name'>[], levels: Pick<WarehouseLevel, 'id' | 'level_number'>[], locations: LocationWithProducts[]): WarehouseLayout {
  const w = WAREHOUSE;
  const rackX = { A: w.backGap / 2 + w.rackDepth * 1.5 + w.aisleWidth, B: w.backGap / 2 + w.rackDepth / 2, C: -w.backGap / 2 - w.rackDepth / 2, D: -w.backGap / 2 - w.rackDepth * 1.5 - w.aisleWidth };
  const auxiliaryX = rackX.D - w.rackDepth / 2 - w.margin - w.auxiliaryWidth / 2;
  const modules: LayoutModule[] = [];
  const eligible = locations.filter(l => l.code.toUpperCase() !== 'SEM-LOCALIZACAO' && l.location_type !== 'transport');
  const assigned = new Set<string>();
  for (const aisle of aisles) {
    const letter = aisle.name.trim().toUpperCase();
    if (!(letter in rackX)) continue;
    const row = eligible.filter(l => l.aisle_id === aisle.id);
    const ordered = [...row].sort((a,b) => a.position_in_aisle - b.position_in_aisle || a.code.localeCompare(b.code, undefined, { numeric: true }));
    // Keep the first occurrence of each position in the main run; append collisions.
    const seen = new Set<number>();
    const regular: LocationWithProducts[] = [], extra: LocationWithProducts[] = [], ground: LocationWithProducts[] = [];
    for (const loc of ordered) {
      const level = levels.find(l => l.id === loc.level_id)?.level_number ?? 0;
      if (level <= 0) { ground.push(loc); continue; }
      if (seen.has(loc.position_in_aisle)) extra.push(loc);
      else { seen.add(loc.position_in_aisle); regular.push(loc); }
    }
    const groups: LocationWithProducts[][] = [];
    for (const run of [regular, extra]) {
      let current: LocationWithProducts[] = [], previous = 0;
      for (const loc of run) {
        const n = levels.find(l => l.id === loc.level_id)?.level_number ?? 0;
        if (current.length && n <= previous) { groups.push(current); current = []; }
        current.push(loc); previous = n;
      }
      if (current.length) groups.push(current);
    }
    groups.push(...ground.map(l => [l]));
    groups.forEach((group, index) => {
      const x = rackX[letter as keyof typeof rackX];
      const z = -index * w.moduleWidth;
      const cells = group.map(location => {
        assigned.add(location.id);
        const level = levels.find(l => l.id === location.level_id)?.level_number ?? 0;
        return { location, level, aisle: letter, position: [x, Math.max(0, level - 1) * w.levelHeight + w.shelfThickness, z] as Point };
      });
      const height = Math.max(...cells.map(c => c.level)) * w.levelHeight;
      modules.push({ id: `${aisle.id}-${index}`, aisle: letter, position: [x, 0, z], height, cells, floor: height === 0 });
    });
  }
  const length = Math.max(w.length, ...modules.map(m => -m.position[2] + w.moduleWidth + w.rearDepth + w.entranceDepth));
  let aux = 0, entry = 0, rear = 0;
  const zones = eligible.filter(l => !assigned.has(l.id)).sort((a,b) => a.code.localeCompare(b.code)).map(location => {
    const kind = location.code === 'ZONA-S' ? 'rear' : ['CONF', 'CAIS DESCARGA'].includes(location.code) ? 'entrance' : 'auxiliary';
    let position: Point;
    let size: [number,number] = [w.zoneWidth,w.zoneDepth];
    if (kind === 'rear') { position = [0,w.shelfThickness,-length+w.entranceDepth+w.rearDepth/2 + rear++ * w.zoneDepth]; size = [rackX.A-rackX.D+w.rackDepth,w.rearDepth-1]; }
    else if (kind === 'entrance') position = [rackX.D + w.zoneWidth/2 + entry++ * (w.zoneWidth+w.margin), w.shelfThickness, w.entranceDepth/2];
    else position = [auxiliaryX + (aux % 2 ? 1 : -1)*w.zoneWidth/2, w.shelfThickness,-Math.floor(aux++ / 2)*(w.zoneDepth+w.margin)];
    return { kind, size, cell: { location, level: 0, aisle: kind === 'rear' ? 'S' : 'Outras zonas', position } } as LayoutZone;
  });
  const auxiliaryLength = Math.ceil(aux/2)*(w.zoneDepth+w.margin)+w.entranceDepth+w.rearDepth;
  return { modules, cells: modules.flatMap(m => m.cells), zones, width: rackX.A-auxiliaryX+w.auxiliaryWidth/2+w.rackDepth/2+2*w.margin, length: Math.max(length,auxiliaryLength), rackX, auxiliaryX };
}
