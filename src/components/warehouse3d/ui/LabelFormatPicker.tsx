import { useId } from 'react';
import type { LabelFormat } from '@/lib/scanner/labels';

interface Props {
  value: LabelFormat;
  onChange(format: LabelFormat): void;
}

const STORAGE_KEY = 'warehouse3d-label-format';

export function isLabelFormat(value: unknown): value is LabelFormat {
  return value === 'ql700' || value === 'thermal' || value === 'a4';
}

/** Memorizes the label format the operator last used on this device. */
export function readLabelFormat(): LabelFormat {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isLabelFormat(saved) ? saved : 'ql700';
  } catch {
    return 'ql700';
  }
}

export function LabelFormatPicker({ value, onChange }: Props) {
  const id = useId();
  return (
    <label htmlFor={id} className="block space-y-1">
      <span className="text-sm">Formato das etiquetas</span>
      <select
        id={id}
        value={value}
        className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-[16px] text-foreground"
        onChange={event => {
          const format = event.target.value;
          if (!isLabelFormat(format)) return;
          try {
            localStorage.setItem(STORAGE_KEY, format);
          } catch {
            // The choice still works when storage is blocked.
          }
          onChange(format);
        }}
      >
        <option value="ql700">Brother QL-700 62×29</option>
        <option value="thermal">Térmica 100×50</option>
        <option value="a4">A4</option>
      </select>
    </label>
  );
}

export default LabelFormatPicker;
