import type { WarehouseLayout } from './warehouseLayout';

export type ColorMode = 'occupancy' | 'units' | 'idle';
export type ViewMode = 'orbit' | 'rack' | 'walk';
export type ViewPreset =
  | 'perspective'
  | 'aerial'
  | 'aisle-ab'
  | 'aisle-cd'
  | 'entrance'
  | 'zone-e'
  | 'conference'
  | 'zone-s';

export interface ColiChip {
  colis: number;
  location: string;
  quantity: number;
}

/** One product as seen from inside one location. */
export interface CellProduct {
  productId: string;
  code: string;
  name: string;
  totalColis: number;
  sets: number;
  unitsHere: number;
  colisHere: number[];
  chips: ColiChip[];
  /** The count records of this product inside this location: what a transfer may move. */
  rowsHere: { countId: string; colis: number; quantity: number }[];
  idleDays: number | null;
  idleBasis: 'saida' | 'entrada' | 'none';
  belowMinimum: boolean;
  lastEntryAt: string | null;
}

/** A rack/floor cell with everything the scene and the popups need. */
export interface CellVisual {
  id: string;
  code: string;
  aisle: string;
  level: number;
  moduleIndex: number;
  moduleCount: number;
  position: [number, number, number];
  size: [number, number, number];
  occupied: boolean;
  products: number;
  units: number;
  idleDays: number | null;
  belowMinimum: boolean;
  requiresForklift: boolean;
  color: string | null;
  items: CellProduct[];
}

export interface ZoneVisual {
  id: string;
  code: string;
  label: string;
  kind: 'rear' | 'entrance' | 'auxiliary';
  position: [number, number, number];
  size: [number, number];
  occupied: boolean;
  units: number;
  color: string | null;
  items: CellProduct[];
}

export interface ProductLocationRow {
  code: string;
  sets: number;
  units: number;
  colis: number[];
}

export interface ProductColisRow {
  colis: number;
  rows: { countId: string; location: string; quantity: number }[];
}

export interface ProductIndex {
  id: string;
  code: string;
  name: string;
  barcodes: string[];
  totalColis: number;
  minStock: number;
  sets: number;
  units: number;
  orphans: number;
  locations: ProductLocationRow[];
  perColis: ProductColisRow[];
  lastEntryAt: string | null;
  idleDays: number | null;
  idleBasis: 'saida' | 'entrada' | 'none';
}

export interface Warehouse3DData {
  layout: WarehouseLayout;
  cells: CellVisual[];
  zones: ZoneVisual[];
  products: ProductIndex[];
  locationCodes: string[];
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export interface EngineEvents {
  onPick(cellId: string | null, screen: { x: number; y: number } | null): void;
  onDoublePick(cellId: string): void;
  onFloorPick(point: [number, number, number]): void;
  onModeChange(mode: ViewMode): void;
  onReady(): void;
}

export interface EngineHandle {
  setData(cells: CellVisual[], zones: ZoneVisual[], layout: WarehouseLayout): void;
  setColors(colors: Record<string, string | null>): void;
  setLevelFilter(level: number | null): void;
  setLabelsVisible(visible: boolean): void;
  setHighlight(ids: string[]): void;
  select(cellId: string | null): void;
  flyTo(cellId: string): void;
  flyToPoint(point: [number, number, number]): void;
  setView(preset: ViewPreset): void;
  enterRack(moduleId: string, level: number | null): void;
  setRackLevel(level: number | null): void;
  stepRackModule(delta: number): void;
  exitRack(): void;
  enterWalk(): void;
  exitWalk(): void;
  walkTo(point: [number, number, number]): void;
  setJoystick(vector: { x: number; y: number } | null): void;
  zoomBy(factor: number): void;
  rotateBy(radians: number): void;
  toggleAerial(): void;
  home(): void;
  setSheetOpen(open: boolean): void;
  dispose(): void;
}

export interface FiltersState {
  colorMode: ColorMode;
  idleThreshold: number;
  level: number | null;
  showLabels: boolean;
  showIdle: boolean;
}

export const DEFAULT_FILTERS: FiltersState = {
  colorMode: 'occupancy',
  idleThreshold: 30,
  level: null,
  showLabels: false,
  showIdle: false,
};

export const VIEW_PRESETS: { id: ViewPreset; label: string }[] = [
  { id: 'perspective', label: 'Perspetiva' },
  { id: 'aerial', label: 'Aérea' },
  { id: 'aisle-ab', label: 'Corredor A–B' },
  { id: 'aisle-cd', label: 'Corredor C–D' },
  { id: 'entrance', label: 'Entrada' },
  { id: 'zone-e', label: 'Zona E' },
  { id: 'conference', label: 'Conferência' },
  { id: 'zone-s', label: 'Zona S' },
];
