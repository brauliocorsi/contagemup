import { useId } from 'react';
import { Forklift, X } from 'lucide-react';
import type { ColorMode } from '../types';
import { BELOW_MIN, cellColor } from '../lib/colorModes';

interface Props {
  open: boolean;
  onClose(): void;
  mode: ColorMode;
}

const sampleColor = (mode: ColorMode, products: number, units = 1, idleDays: number | null = null) =>
  cellColor({ products, units, idleDays, belowMinimum: false }, mode, 30, 100) ?? undefined;

export function LegendPanel({ open, onClose, mode }: Props) {
  const id = useId();
  if (!open) return null;

  const samples =
    mode === 'occupancy'
      ? [
          { label: '1 produto', color: sampleColor('occupancy', 1) },
          { label: '2–4 produtos', color: sampleColor('occupancy', 2) },
          { label: '5 ou mais produtos', color: sampleColor('occupancy', 5) },
        ]
      : mode === 'units'
        ? [
            { label: 'Poucas unidades', color: sampleColor('units', 1, 1) },
            { label: 'Quantidade intermédia', color: sampleColor('units', 1, 10) },
            { label: 'Muitas unidades', color: sampleColor('units', 1, 100) },
          ]
        : [
            { label: 'Sem dados ou abaixo do limite', color: sampleColor('idle', 1, 1, null) },
            { label: 'A partir do limite de dias', color: sampleColor('idle', 1, 1, 30) },
            { label: 'Mais tempo acima do limite', color: sampleColor('idle', 1, 1, 60) },
          ];

  const title = mode === 'occupancy' ? 'Ocupação' : mode === 'units' ? 'Unidades' : 'Parado';

  return (
    <section aria-labelledby={`${id}-title`} className="w3d-glass w-72 max-w-full rounded-2xl p-3 text-foreground">
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="font-semibold">
          Legenda · {title}
        </h2>
        <button type="button" className="w3d-icon-btn shrink-0" aria-label="Fechar legenda" onClick={onClose}>
          <X aria-hidden="true" size={18} />
        </button>
      </header>

      <ul className="space-y-2 text-sm">
        {samples.map(sample => (
          <li key={sample.label} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded border border-border/40" style={{ background: sample.color }} />
            <span>{sample.label}</span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded border border-dashed border-border bg-transparent" />
          <span>Célula vazia</span>
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded border-2" style={{ background: BELOW_MIN, borderColor: BELOW_MIN }} />
          <span className="text-destructive">abaixo do mínimo</span>
        </li>
        <li className="flex items-center gap-2">
          <Forklift aria-hidden="true" size={16} className="shrink-0 text-muted-foreground" />
          <span>precisa de empilhador</span>
        </li>
      </ul>

      {mode === 'units' && <p className="mt-3 text-xs text-muted-foreground">Da cor mais clara à mais escura, conforme a quantidade.</p>}
      {mode === 'idle' && <p className="mt-3 text-xs text-muted-foreground">Do âmbar ao vermelho acima do limite escolhido nos filtros.</p>}
    </section>
  );
}

export default LegendPanel;
