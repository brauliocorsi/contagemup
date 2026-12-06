import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import type { ColorMode, FiltersState } from '../types';

interface Props {
  open: boolean;
  onOpenChange(v: boolean): void;
  filters: FiltersState;
  onChange(next: FiltersState): void;
  summary: { locations: number; products: number; units: number; idleItems: number; belowMinimum: number };
  ranking: { code: string; idleDays: number }[];
  onShowAllIdle(): void;
}

const COLOR_MODES: { value: ColorMode; label: string }[] = [
  { value: 'occupancy', label: 'Ocupação' },
  { value: 'units', label: 'Unidades' },
  { value: 'idle', label: 'Parado' },
];

export function FiltersDrawer({ open, onOpenChange, filters, onChange, summary, ranking, onShowAllIdle }: Props) {
  const id = useId();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onOpenChange);
  closeRef.current = onOpenChange;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement;
    const panel = panelRef.current;
    panel?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current(false);
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const items = Array.from(
        panel.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex="0"]'),
      ).filter(element => element.getClientRects().length > 0);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        panel.focus();
      } else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('keydown', handleKey, true);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [open]);

  if (!open) return null;

  const rankingTop = [...ranking].sort((a, b) => b.idleDays - a.idleDays).slice(0, 8);
  const number = new Intl.NumberFormat('pt-PT');
  const summaryRows = [
    ['Localizações ocupadas', summary.locations],
    ['Produtos', summary.products],
    ['Unidades', summary.units],
    ['Itens parados', summary.idleItems],
    ['Abaixo do mínimo', summary.belowMinimum],
  ] as const;

  const choiceClass =
    'min-h-11 rounded-lg border border-border/60 px-3 py-2 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[active=true]:border-primary data-[active=true]:bg-primary data-[active=true]:text-primary-foreground';

  return (
    <div
      className="fixed inset-0 z-50 bg-background/30"
      onClick={event => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        className="w3d-glass-strong absolute inset-y-0 right-0 flex w-full max-w-sm flex-col text-foreground outline-none"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-border/40 px-4 py-3">
          <h2 id={`${id}-title`} className="text-lg font-semibold">
            Filtros
          </h2>
          <button type="button" className="w3d-icon-btn" aria-label="Fechar filtros" onClick={() => onOpenChange(false)}>
            <X aria-hidden="true" size={20} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4">
          <fieldset>
            <legend className="mb-2 font-medium">Cor das localizações</legend>
            <div className="grid grid-cols-3 gap-2">
              {COLOR_MODES.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={choiceClass}
                  aria-pressed={filters.colorMode === value}
                  data-active={filters.colorMode === value ? 'true' : undefined}
                  onClick={() => onChange({ ...filters, colorMode: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-medium">Parado há mais de</legend>
            <div className="grid grid-cols-4 gap-2">
              {[30, 60, 90, 180].map(days => (
                <button
                  key={days}
                  type="button"
                  className={choiceClass}
                  aria-label={`${days} dias`}
                  aria-pressed={filters.idleThreshold === days}
                  data-active={filters.idleThreshold === days ? 'true' : undefined}
                  onClick={() => onChange({ ...filters, idleThreshold: days })}
                >
                  {days}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Dias sem saída</p>
          </fieldset>

          <div>
            <label htmlFor={`${id}-level`} className="mb-2 block font-medium">
              Nível da rack
            </label>
            <select
              id={`${id}-level`}
              value={filters.level ?? ''}
              onChange={event => onChange({ ...filters, level: event.target.value === '' ? null : Number(event.target.value) })}
              className="min-h-11 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-[16px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Todos</option>
              {[1, 2, 3, 4, 5].map(level => (
                <option key={level} value={level}>
                  N{level}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">Mostrar</legend>
            <div className="flex min-h-11 items-center justify-between gap-4">
              <label htmlFor={`${id}-labels`} className="cursor-pointer text-sm">
                Etiquetas em todas as células
              </label>
              <Switch id={`${id}-labels`} checked={filters.showLabels} onCheckedChange={showLabels => onChange({ ...filters, showLabels })} />
            </div>
            <div className="flex min-h-11 items-center justify-between gap-4">
              <label htmlFor={`${id}-idle`} className="cursor-pointer text-sm">
                Estado de saída
              </label>
              <Switch id={`${id}-idle`} checked={filters.showIdle} onCheckedChange={showIdle => onChange({ ...filters, showIdle })} />
            </div>
          </fieldset>

          <section aria-labelledby={`${id}-ranking`}>
            <h3 id={`${id}-ranking`} className="mb-2 font-medium">
              Mais tempo parado
            </h3>
            {rankingTop.length ? (
              <ol className="divide-y divide-border/40">
                {rankingTop.map((item, index) => (
                  <li key={`${item.code}-${index}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 break-words">
                      <span className="mr-2 text-muted-foreground">{index + 1}.</span>
                      {item.code}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{number.format(item.idleDays)} dias</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">Sem itens parados.</p>
            )}
            <button
              type="button"
              className="mt-3 min-h-11 w-full rounded-lg border border-border/60 px-3 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={onShowAllIdle}
            >
              Ver todos os itens parados
            </button>
          </section>

          <section aria-labelledby={`${id}-summary`}>
            <h3 id={`${id}-summary`} className="mb-2 font-medium">
              Resumo
            </h3>
            <dl className="space-y-2 text-sm">
              {summaryRows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular-nums">{number.format(value)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </aside>
    </div>
  );
}

export default FiltersDrawer;
