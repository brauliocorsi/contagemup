import { Color } from 'three';
export function sceneTheme() {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => new Color(`hsl(${css.getPropertyValue(name).trim().replace(/\s+/g, ',')})`).getStyle();
  return { floor: color('--warehouse-floor'), grid: color('--warehouse-grid'), steel: color('--warehouse-steel'), shelf: color('--warehouse-shelf'), empty: color('--warehouse-empty'), single: color('--warehouse-single'), multiple: color('--warehouse-multiple'), split: color('--warehouse-split'), full: color('--primary'), highlight: color('--warehouse-highlight'), forklift: color('--warning'), text: color('--warehouse-ink'), light: color('--surface'), background: color('--warehouse-background') };
}
export type SceneTheme = ReturnType<typeof sceneTheme>;
