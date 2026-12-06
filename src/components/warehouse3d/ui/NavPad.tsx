import { Footprints, Home, Info, Map, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import type { ViewMode } from '../types';

interface Props {
  mode: ViewMode;
  isMobile: boolean;
  onZoom(factor: number): void;
  onRotate(radians: number): void;
  onToggleAerial(): void;
  onWalk(): void;
  onHome(): void;
  onLegend(): void;
}

export function NavPad({ mode, isMobile, onZoom, onRotate, onToggleAerial, onWalk, onHome, onLegend }: Props) {
  const buttons = [
    { label: 'Aproximar', Icon: Plus, action: () => onZoom(1.25) },
    { label: 'Afastar', Icon: Minus, action: () => onZoom(0.8) },
    { label: 'Rodar à esquerda', Icon: RotateCcw, action: () => onRotate(0.35) },
    { label: 'Rodar à direita', Icon: RotateCw, action: () => onRotate(-0.35) },
    { label: 'Vista aérea', Icon: Map, action: onToggleAerial },
    { label: 'Modo a pé', Icon: Footprints, action: onWalk, active: mode === 'walk' },
    { label: 'Vista inicial', Icon: Home, action: onHome },
    { label: 'Legenda', Icon: Info, action: onLegend },
  ];

  return (
    <nav
      aria-label="Navegação do armazém"
      className={`w3d-glass flex shrink-0 flex-col gap-1 rounded-2xl p-1.5 ${isMobile ? 'flex-row flex-wrap justify-end' : ''}`}
    >
      {buttons.map(({ label, Icon, action, active }) => (
        <button
          key={label}
          type="button"
          className="w3d-icon-btn"
          aria-label={label}
          title={label}
          aria-pressed={active}
          data-active={active ? 'true' : undefined}
          onClick={action}
        >
          <Icon aria-hidden="true" size={20} />
        </button>
      ))}
    </nav>
  );
}

export default NavPad;
