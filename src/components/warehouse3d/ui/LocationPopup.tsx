import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { CellProduct, CellVisual, FiltersState } from '../types';
import { CurrentLocationContext, ProductRow } from './ProductRow';

interface Props {
  cell: CellVisual;
  filters: FiltersState;
  x: number;
  y: number;
  onClose(): void;
  onSelectProduct(productId: string): void;
  onTransfer(item: CellProduct): void;
  onPrint(item: CellProduct): void;
  onFlyToLocation(code: string): void;
  onOpenList(): void;
  onRack(): void;
  onZoom(): void;
}

export function LocationPopup({ cell, filters, x, y, onClose, onSelectProduct, onTransfer, onPrint, onFlyToLocation, onOpenList, onRack, onZoom }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const place = () => {
      const margin = 8;
      const gap = 12;
      const width = panel.offsetWidth;
      const height = panel.offsetHeight;
      const below = y + gap;
      const desiredTop = below + height <= window.innerHeight - margin ? below : y - gap - height;
      setPosition({
        left: Math.max(margin, Math.min(x + gap, window.innerWidth - width - margin)),
        top: Math.max(margin, Math.min(desiredTop, window.innerHeight - height - margin)),
      });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [x, y]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !panelRef.current?.contains(event.target)) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose]);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={`Localização ${cell.code}`}
      className="w3d-glass fixed z-40 flex w-[304px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-xl text-foreground"
      style={{ left: position.left, top: position.top, maxHeight: 'calc(100dvh - 16px)' }}
    >
      <header className="shrink-0 border-b border-border/40 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="break-words text-2xl font-bold">{cell.code}</h2>
          <button type="button" className="w3d-icon-btn shrink-0" onClick={onClose} aria-label="Fechar localização">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-1 text-xs text-muted-foreground">
          Rua {cell.aisle} · módulo {cell.moduleIndex + 1} de {cell.moduleCount} ·{' '}
          {cell.level === 0 ? 'Chão' : `Nível ${cell.level}`}
        </p>

        {cell.requiresForklift && <span className="w3d-pill mt-2">Precisa de empilhador</span>}

        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-muted-foreground">Produtos</dt>
            <dd className="font-semibold">{cell.products}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Unidades</dt>
            <dd className="font-semibold">{cell.units}</dd>
          </div>
        </dl>

        {filters.showIdle && cell.idleDays !== null && (
          <p className="mt-2 text-xs text-muted-foreground">Parado há {cell.idleDays} dias</p>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
        <CurrentLocationContext.Provider value={cell.code}>
          {cell.items.slice(0, 8).map(item => (
            <ProductRow
              key={item.productId}
              item={item}
              filters={filters}
              dense
              onSelectProduct={onSelectProduct}
              onTransfer={onTransfer}
              onPrint={onPrint}
              onFlyToLocation={onFlyToLocation}
            />
          ))}
        </CurrentLocationContext.Provider>

        {cell.items.length === 0 && <p className="py-4 text-sm text-muted-foreground">Sem produtos nesta localização.</p>}

        {cell.items.length > 8 && (
          <button type="button" className="min-h-10 w-full text-left text-sm font-medium text-primary" onClick={onOpenList}>
            + {cell.items.length - 8} produtos
          </button>
        )}
      </div>

      <footer className="flex shrink-0 flex-wrap gap-2 border-t border-border/40 p-3">
        <button
          type="button"
          className="min-h-10 w-full rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"
          onClick={onOpenList}
        >
          Lista completa ({cell.products})
        </button>
        <button type="button" className="min-h-10 flex-1 rounded-lg border border-border px-2 text-sm" onClick={onRack}>
          Ver rack
        </button>
        <button type="button" className="min-h-10 flex-1 rounded-lg border border-border px-2 text-sm" onClick={onZoom}>
          Aproximar
        </button>
      </footer>
    </div>
  );
}

export default LocationPopup;
