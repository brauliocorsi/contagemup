import type { ReactNode } from 'react';
import { Box, ListOrdered, ScanBarcode, SlidersHorizontal } from 'lucide-react';

interface Props {
  isMobile: boolean;
  organizeActive: boolean;
  filtersActive: boolean;
  onScanner(): void;
  onOrganize(): void;
  onFilters(): void;
  children: ReactNode;
}

export function TopBar({ isMobile, organizeActive, filtersActive, onScanner, onOrganize, onFilters, children }: Props) {
  return (
    <header className="w3d-glass relative z-30 flex min-w-0 items-center gap-2 rounded-2xl p-2 text-foreground">
      <span className="hidden shrink-0 p-2 text-primary sm:inline-flex">
        <Box aria-hidden="true" size={24} />
        <span className="sr-only">Armazém 3D</span>
      </span>

      <div className="min-w-0 flex-1">{children}</div>

      <div className="flex shrink-0 items-center gap-1">
        <button type="button" className="w3d-icon-btn" aria-label="Leitor de código de barras" title="Leitor de código de barras" onClick={onScanner}>
          <ScanBarcode aria-hidden="true" size={20} />
        </button>
        <button
          type="button"
          className="w3d-icon-btn"
          aria-label="Organizar"
          aria-pressed={organizeActive}
          data-active={organizeActive ? 'true' : undefined}
          title="Organizar"
          onClick={onOrganize}
        >
          <ListOrdered aria-hidden="true" size={20} />
        </button>
        <button
          type="button"
          className="w3d-icon-btn"
          aria-label="Filtros"
          aria-pressed={filtersActive}
          data-active={filtersActive ? 'true' : undefined}
          title="Filtros"
          onClick={onFilters}
        >
          <SlidersHorizontal aria-hidden="true" size={20} />
        </button>
      </div>

      {!isMobile && <span className="sr-only">Controlos do armazém</span>}
    </header>
  );
}

export default TopBar;
