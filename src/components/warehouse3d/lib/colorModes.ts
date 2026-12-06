export type ColorMode = 'occupancy' | 'units' | 'idle';
export const BELOW_MIN = '#d7263d';
export interface CellColorInput { products: number; units: number; idleDays: number | null; belowMinimum: boolean }
const lerp = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
};
/** Returns null for an empty cell. */
export function cellColor(c: CellColorInput, mode: ColorMode, idleThreshold: number, maxUnits: number): string | null {
  if (c.products === 0) return null;
  if (c.belowMinimum) return BELOW_MIN;
  if (mode === 'occupancy') return c.products === 1 ? '#2f9e5b' : c.products <= 4 ? '#2f6fd6' : '#7b3fd1';
  if (mode === 'units') {
    const t = maxUnits > 1 ? Math.log(1 + Math.max(0, c.units)) / Math.log(1 + maxUnits) : 1;
    return lerp('#cfe8e0', '#0b6e6e', Math.min(1, t));
  }
  if (c.idleDays == null || c.idleDays < idleThreshold) return '#c9ccd1';
  return lerp('#f2a93b', '#c0262d', Math.min(1, (c.idleDays - idleThreshold) / idleThreshold));
}
