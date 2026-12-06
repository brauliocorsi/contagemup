import { useEffect } from 'react';
import { X } from 'lucide-react';

interface Props {
  aisle: string;
  moduleIndex: number;
  moduleCount: number;
  levels: { level: number; products: number; units: number }[];
  activeLevel: number | null;
  onStepModule(delta: number): void;
  onLevel(level: number | null): void;
  onClose(): void;
}

export function RackModePanel({ aisle, moduleIndex, moduleCount, levels, activeLevel, onStepModule, onLevel, onClose }: Props) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <aside
      aria-label={`Rack da rua ${aisle}`}
      className="w3d-glass max-h-[70dvh] w-60 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl p-3 text-foreground"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Rua {aisle}</h2>
        <button type="button" className="w3d-icon-btn" aria-label="Sair da rack" onClick={onClose}>
          <X size={18} />
        </button>
      </header>

      <div className="my-3 flex items-center justify-between gap-1">
        <button type="button" className="w3d-icon-btn shrink-0" aria-label="Módulo anterior" disabled={moduleCount <= 1} onClick={() => onStepModule(-1)}>
          ◀
        </button>
        <p className="text-center text-sm">
          módulo {moduleIndex + 1} de {moduleCount}
        </p>
        <button type="button" className="w3d-icon-btn shrink-0" aria-label="Módulo seguinte" disabled={moduleCount <= 1} onClick={() => onStepModule(1)}>
          ▶
        </button>
      </div>

      <div className="space-y-2" aria-label="Níveis da rack">
        <button
          type="button"
          aria-pressed={activeLevel === null}
          className={`min-h-11 w-full rounded-lg border px-3 text-left ${activeLevel === null ? 'border-primary bg-primary/10 text-primary' : 'border-border/40'}`}
          onClick={() => onLevel(null)}
        >
          Todos os níveis
        </button>

        {[...levels]
          .sort((a, b) => b.level - a.level)
          .map(entry => (
            <button
              key={entry.level}
              type="button"
              aria-pressed={activeLevel === entry.level}
              className={`min-h-14 w-full rounded-lg border px-3 py-2 text-left ${activeLevel === entry.level ? 'border-primary bg-primary/10 text-primary' : 'border-border/40'}`}
              onClick={() => onLevel(entry.level)}
            >
              <span className="block font-semibold">Nível {entry.level}</span>
              <span className="block text-xs text-muted-foreground">
                {entry.products} produtos · {entry.units} unidades
              </span>
            </button>
          ))}
      </div>
    </aside>
  );
}

export default RackModePanel;
