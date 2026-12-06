import { VIEW_PRESETS, type ViewPreset } from '../types';

interface Props {
  active: ViewPreset | null;
  onPreset(p: ViewPreset): void;
  isMobile: boolean;
}

export function ViewsBar({ active, onPreset, isMobile }: Props) {
  return (
    <nav
      aria-label="Vistas do armazém"
      className={`w3d-glass flex max-w-full gap-1 rounded-xl p-1 text-foreground ${
        isMobile ? 'w3d-no-scrollbar snap-x snap-proximity overflow-x-auto' : 'flex-wrap'
      }`}
    >
      {VIEW_PRESETS.map(preset => (
        <button
          key={preset.id}
          type="button"
          data-active={active === preset.id ? 'true' : undefined}
          aria-pressed={active === preset.id}
          onClick={() => onPreset(preset.id)}
          className="min-h-10 shrink-0 snap-start whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
        >
          {preset.label}
        </button>
      ))}
    </nav>
  );
}

export default ViewsBar;
