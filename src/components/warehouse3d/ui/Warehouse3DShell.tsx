import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { toast } from 'sonner';
import { WarehouseEngine } from '../engine/WarehouseEngine';
import { useWarehouse3DData } from '../hooks/useWarehouse3DData';
import { useCountsRealtime } from '../hooks/useCountsRealtime';
import { useQuickTransfer } from '../hooks/useQuickTransfer';
import { cellColor } from '../lib/colorModes';
import { buildSetTransfer } from '../lib/quickTransfer';
import { simulateVisualPlan } from '../lib/organizePlan';
import { search, stripColiSuffix, type SearchHit } from '../lib/search';
import { DEFAULT_FILTERS, type CellProduct, type FiltersState, type ViewMode, type ViewPreset } from '../types';
import { LocationPopup } from './LocationPopup';
import { BottomSheet } from './BottomSheet';
import { ProductRow, CurrentLocationContext } from './ProductRow';
import { FullListDialog } from './FullListDialog';
import { TopBar } from './TopBar';
import { SearchBox } from './SearchBox';
import { ScannerInput } from './ScannerInput';
import { ViewsBar } from './ViewsBar';
import { NavPad } from './NavPad';
import { Joystick } from './Joystick';
import { FiltersDrawer } from './FiltersDrawer';
import { LegendPanel } from './LegendPanel';
import { QuickTransfer } from './QuickTransfer';
import { ProductPanel } from './ProductPanel';
import { OrganizePanel, type OrganizeMove } from './OrganizePanel';
import { RackModePanel } from './RackModePanel';
import { printLabels, productColiLabels, type LabelFormat } from '@/lib/scanner/labels';

const PLAN_KEY = 'warehouse3d-organize-plan';

interface Handlers {
  onPick(cellId: string | null, screen: { x: number; y: number } | null): void;
  onModeChange(mode: ViewMode): void;
}

/** Full-screen warehouse scene with the glass interface on top. */
export function Warehouse3DShell() {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WarehouseEngine | null>(null);
  const handlersRef = useRef<Handlers>({ onPick: () => undefined, onModeChange: () => undefined });
  const [ready, setReady] = useState(false);

  const data = useWarehouse3DData();
  useCountsRealtime(ready);
  const { transfer, pending } = useQuickTransfer();

  const [filters, setFilters] = useState<FiltersState>(DEFAULT_FILTERS);
  const [mode, setMode] = useState<ViewMode>('orbit');
  const [selected, setSelected] = useState<string | null>(null);
  const [popupAt, setPopupAt] = useState<{ x: number; y: number } | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [transferFor, setTransferFor] = useState<{ cellId: string; item: CellProduct } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [activeView, setActiveView] = useState<ViewPreset | null>('perspective');
  const [highlight, setHighlight] = useState<string[]>([]);
  const [organizeActive, setOrganizeActive] = useState(false);
  const [plan, setPlan] = useState<OrganizeMove[]>(() => {
    try {
      const raw = localStorage.getItem(PLAN_KEY);
      return raw ? (JSON.parse(raw) as OrganizeMove[]) : [];
    } catch {
      return [];
    }
  });
  const [fullscreen, setFullscreen] = useState(false);
  const display = useMemo(
    () => simulateVisualPlan(data.cells, data.zones, plan.filter(move => move.status === 'pending')),
    [data.cells, data.zones, plan],
  );
  const displayCells = display.cells;
  const displayZones = display.zones;
  const [hint, setHint] = useState(true);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  const [dark, setDark] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(media.matches);
    media.addEventListener('change', onChange);
    const theme = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      media.removeEventListener('change', onChange);
      theme.disconnect();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
  }, [plan]);

  useEffect(() => {
    const timer = window.setTimeout(() => setHint(false), 9000);
    return () => window.clearTimeout(timer);
  }, []);

  // ---------------------------------------------------------------- engine
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const engine = new WarehouseEngine(container, {
      events: {
        onPick: (cellId, screen) => handlersRef.current.onPick(cellId, screen),
        onDoublePick: () => undefined,
        onFloorPick: () => undefined,
        onModeChange: next => handlersRef.current.onModeChange(next),
        onReady: () => setReady(true),
      },
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      isMobile: window.matchMedia('(max-width: 767px)').matches,
      dark: document.documentElement.classList.contains('dark'),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!displayCells.length) return;
    engineRef.current?.setData(displayCells, displayZones, data.layout);
  }, [displayCells, displayZones, data.layout]);

  const colors = useMemo(() => {
    const maxUnits = Math.max(1, ...displayCells.map(c => c.units));
    const out: Record<string, string | null> = {};
    for (const cell of displayCells) {
      out[cell.id] = cellColor(
        { products: cell.products, units: cell.units, idleDays: cell.idleDays, belowMinimum: cell.belowMinimum },
        filters.colorMode,
        filters.idleThreshold,
        maxUnits,
      );
    }
    return out;
  }, [displayCells, filters.colorMode, filters.idleThreshold]);

  useEffect(() => {
    engineRef.current?.setColors(colors);
  }, [colors]);

  useEffect(() => {
    engineRef.current?.setLevelFilter(filters.level);
  }, [filters.level]);

  useEffect(() => {
    engineRef.current?.setLabelsVisible(filters.showLabels);
  }, [filters.showLabels]);

  useEffect(() => {
    engineRef.current?.setHighlight(highlight);
  }, [highlight]);

  useEffect(() => {
    engineRef.current?.setSheetOpen(isMobile && (transferFor != null || selected != null || productId != null));
  }, [isMobile, transferFor, selected, productId]);

  useEffect(() => {
    if (!data.error) return;
    toast.error('Não foi possível carregar o armazém');
  }, [data.error]);

  // ------------------------------------------------------------- selection
  const cell = useMemo(() => displayCells.find(c => c.id === selected) ?? null, [displayCells, selected]);
  const zone = useMemo(() => displayZones.find(z => z.id === selected) ?? null, [displayZones, selected]);
  const product = useMemo(() => data.products.find(p => p.id === productId) ?? null, [data.products, productId]);

  const clearSelection = useCallback(() => {
    setSelected(null);
    setPopupAt(null);
    setTransferFor(null);
    setSheetExpanded(false);
    engineRef.current?.select(null);
  }, []);

  const flyToLocation = useCallback(
    (code: string) => {
      const target = displayCells.find(c => c.code.toUpperCase() === code.toUpperCase()) ?? displayZones.find(z => z.code.toUpperCase() === code.toUpperCase());
      if (!target) {
        toast.error(`Localização ${code} não está no mapa`);
        return;
      }
      setPopupAt(window.matchMedia('(max-width: 767px)').matches ? null : { x: window.innerWidth * 0.58, y: window.innerHeight * 0.32 });
      setTransferFor(null);
      engineRef.current?.flyTo(target.id);
      setSelected(target.id);
    },
    [displayCells, displayZones],
  );

  const openProduct = useCallback(
    (id: string) => {
      const found = data.products.find(p => p.id === id);
      if (!found) return;
      setProductId(id);
      setHighlight([...found.locations.map(l => displayCells.find(c => c.code.toUpperCase() === l.code.toUpperCase())?.id).filter((v): v is string => Boolean(v))]);
    },
    [data.products, displayCells],
  );

  const handlePick = useCallback(
    (cellId: string | null, screen: { x: number; y: number } | null) => {
      if (!cellId) {
        clearSelection();
        return;
      }
      setProductId(null);
      setHighlight([]);
      setSelected(cellId);
      setTransferFor(null);
      if (window.matchMedia('(max-width: 767px)').matches) setSheetExpanded(false);
      else setPopupAt(screen);
    },
    [clearSelection],
  );

  handlersRef.current.onPick = handlePick;
  handlersRef.current.onModeChange = setMode;

  // -------------------------------------------------------------- transfer
  const streets = useMemo(() => {
    const byAisle = (letter: string) =>
      data.cells.filter(c => c.aisle === letter).map(c => c.code);
    const zones = data.zones.map(z => z.code);
    return [
      { name: 'Rua A', codes: byAisle('A') },
      { name: 'Rua B', codes: byAisle('B') },
      { name: 'Rua C', codes: byAisle('C') },
      { name: 'Rua D', codes: byAisle('D') },
      { name: 'Zonas', codes: zones },
    ].filter(street => street.codes.length > 0);
  }, [data.cells, data.zones]);

  const runTransfer = useCallback(
    async (item: CellProduct, from: string, sets: number, destination: string) => {
      const origin = data.cells.find(c => c.id === from) ?? data.zones.find(z => z.id === from);
      const originCode = origin?.code ?? from;
      try {
        const rows = item.rowsHere.map(row => ({
          id: row.countId,
          product_id: item.productId,
          colis_number: row.colis,
          quantity: row.quantity,
          location: originCode,
        }));
        const items = buildSetTransfer(rows, item.totalColis, originCode, destination, sets);
        const ok = await transfer(items, `Transferido: ${item.name} ×${sets} · ${originCode} → ${destination}`);
        if (ok) {
          setTransferFor(null);
          data.refresh();
        }
        return ok;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Não foi possível transferir');
        return false;
      }
    },
    [data, transfer],
  );

  const printFor = useCallback(
    async (item: CellProduct) => {
      const format = (localStorage.getItem('warehouse3d-label-format') as LabelFormat) || 'ql700';
      await printLabels(
        productColiLabels(
          { code: item.code, name: item.name, total_colis: item.totalColis },
          { entryDate: item.lastEntryAt },
        ),
        format,
        `etiquetas-${item.code}.pdf`,
      );
    },
    [],
  );

  // --------------------------------------------------------------- search
  const handleSearchHit = useCallback(
    (hit: SearchHit) => {
      if (hit.kind === 'location') {
        flyToLocation(hit.code);
        return;
      }
      openProduct(hit.id);
    },
    [flyToLocation, openProduct],
  );

  const handleScan = useCallback(
    (raw: string) => {
      const code = stripColiSuffix(raw.trim());
      const hits = search(code, data.products, data.locationCodes.map(c => ({ code: c })), 1);
      if (hits.length) handleSearchHit(hits[0]);
      else toast.error(`Nada encontrado para ${raw}`);
    },
    [data.products, data.locationCodes, handleSearchHit],
  );

  // -------------------------------------------------------------- organize
  const addToPlan = useCallback(
    (item: CellProduct, from: string, sets: number, destination: string) => {
      const origin = data.cells.find(c => c.id === from) ?? data.zones.find(z => z.id === from);
      setPlan(current => [
        ...current,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          productId: item.productId,
          code: item.code,
          name: item.name,
          from: origin?.code ?? from,
          to: destination,
          sets,
          n: item.totalColis,
          status: 'pending',
        },
      ]);
      setTransferFor(null);
      toast.success('Adicionado ao plano');
    },
    [data.cells, data.zones],
  );

  const applyPlan = useCallback(async () => {
    const pendingMoves = plan.filter(move => move.status === 'pending');
    let applied = 0;
    for (const move of pendingMoves) {
      const origin = data.cells.find(c => c.code.toUpperCase() === move.from.toUpperCase());
      const item = origin?.items.find(i => i.productId === move.productId);
      if (!item) {
        setPlan(current => current.map(m => (m.id === move.id ? { ...m, status: 'failed', error: 'Produto já não está na origem' } : m)));
        continue;
      }
      const ok = await runTransfer(item, origin!.id, move.sets, move.to);
      if (ok) {
        applied++;
        setPlan(current => current.map(m => (m.id === move.id ? { ...m, status: 'applied' } : m)));
      } else {
        setPlan(current => current.map(m => (m.id === move.id ? { ...m, status: 'failed', error: 'Falha ao transferir' } : m)));
      }
    }
    if (applied) toast.success(`Plano aplicado: ${applied} movimento(s)`);
  }, [plan, data.cells, runTransfer]);

  // ------------------------------------------------------------------ rack
  const rackLevels = useMemo(() => {
    if (!cell) return [];
    const same = displayCells.filter(c => c.aisle === cell.aisle && c.moduleIndex === cell.moduleIndex);
    const byLevel = new Map<number, { products: number; units: number }>();
    for (const c of same) {
      const current = byLevel.get(c.level) ?? { products: 0, units: 0 };
      byLevel.set(c.level, { products: current.products + c.products, units: current.units + c.units });
    }
    return [...byLevel.entries()].sort((a, b) => a[0] - b[0]).map(([level, value]) => ({ level, ...value }));
  }, [cell, displayCells]);

  const summary = useMemo(() => {
    const idleItems = displayCells.filter(c => c.idleDays != null && c.idleDays >= filters.idleThreshold).length;
    return {
      locations: displayCells.filter(c => c.occupied).length + displayZones.filter(z => z.occupied).length,
      products: new Set(displayCells.flatMap(c => c.items.map(i => i.productId))).size,
      units: displayCells.reduce((sum, c) => sum + c.units, 0),
      idleItems,
      belowMinimum: displayCells.filter(c => c.belowMinimum).length,
    };
  }, [displayCells, displayZones, filters.idleThreshold]);

  const ranking = useMemo(
    () =>
      displayCells
        .filter(c => c.idleDays != null)
        .sort((a, b) => (b.idleDays ?? 0) - (a.idleDays ?? 0))
        .slice(0, 8)
        .map(c => ({ code: c.code, idleDays: c.idleDays ?? 0 })),
    [displayCells],
  );

  const sheetOpen = isMobile && !transferFor && !productId && cell != null;
  const transferMode = isMobile && transferFor != null;

  return (
    <div
      className={`relative w-full overflow-hidden bg-background ${
        fullscreen && isMobile ? 'fixed inset-0 z-50 h-dvh' : 'h-[calc(100dvh-9.5rem)] min-h-[420px]'
      }`}
      data-warehouse-3d={ready ? 'true' : undefined}
      data-scene-ready={ready && !data.isLoading ? 'true' : undefined}
    >
      <div ref={containerRef} className="absolute inset-0" />

      {isMobile && (
        <button
          type="button"
          className="w3d-icon-btn absolute right-2 top-2 z-30"
          onClick={() => setFullscreen(value => !value)}
          aria-label={fullscreen ? 'Sair do ecrã inteiro' : 'Ecrã inteiro'}
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
        </button>
      )}

      <div className={`pointer-events-none absolute inset-x-0 top-0 z-30 p-2 ${isMobile ? 'pt-3' : ''}`}>
        <div className="pointer-events-auto">
          <TopBar
            isMobile={isMobile}
            organizeActive={organizeActive}
            filtersActive={filtersOpen}
            onScanner={() => setScannerOpen(value => !value)}
            onOrganize={() => setOrganizeActive(value => !value)}
            onFilters={() => setFiltersOpen(value => !value)}
          >
            <SearchBox products={data.products} locationCodes={data.locationCodes} onPick={handleSearchHit} />
          </TopBar>
        </div>

        {scannerOpen && (
          <div className="pointer-events-auto mt-2">
            <ScannerInput
              products={data.products}
              locationCodes={data.locationCodes}
              onPick={hit => {
                handleSearchHit(hit);
                setScannerOpen(false);
              }}
              onClose={() => setScannerOpen(false)}
            />
          </div>
        )}
      </div>

      {hint && !isMobile && (
        <p className="w3d-glass pointer-events-none absolute bottom-24 left-1/2 z-20 -translate-x-1/2 rounded-lg px-3 py-2 text-xs text-muted-foreground">
          Arraste para rodar · pince para aproximar · toque numa localização (2× abre a rack)
        </p>
      )}

      {data.isLoading && (
        <p className="w3d-glass absolute inset-x-0 top-1/2 z-20 mx-auto w-fit rounded-lg px-4 py-2 text-sm">A carregar o armazém…</p>
      )}

      {data.error && (
        <p className="w3d-glass absolute inset-x-0 top-1/2 z-20 mx-auto w-fit rounded-lg px-4 py-2 text-sm text-destructive">
          Não foi possível carregar o armazém.
        </p>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 p-2">
        <div className={`pointer-events-auto flex gap-2 ${isMobile ? 'flex-col-reverse items-end' : 'items-end justify-between'}`}>
          <ViewsBar
            active={activeView}
            onPreset={preset => {
              setActiveView(preset);
              engineRef.current?.setView(preset);
            }}
            isMobile={isMobile}
          />
          <NavPad
            mode={mode}
            isMobile={isMobile}
            onZoom={factor => engineRef.current?.zoomBy(factor)}
            onRotate={radians => engineRef.current?.rotateBy(radians)}
            onToggleAerial={() => engineRef.current?.toggleAerial()}
            onWalk={() => (mode === 'walk' ? engineRef.current?.exitWalk() : engineRef.current?.enterWalk())}
            onHome={() => {
              setActiveView('perspective');
              engineRef.current?.home();
              clearSelection();
            }}
            onLegend={() => setLegendOpen(value => !value)}
          />
        </div>
      </div>

      {mode === 'walk' && (
        <div className="absolute bottom-24 left-4 z-40">
          <Joystick onChange={vector => engineRef.current?.setJoystick(vector)} />
        </div>
      )}

      {mode === 'rack' && cell && (
        <div className="absolute left-2 top-20 z-30 w-56">
          <RackModePanel
            aisle={cell.aisle}
            moduleIndex={cell.moduleIndex}
            moduleCount={cell.moduleCount}
            levels={rackLevels}
            activeLevel={filters.level}
            onStepModule={delta => engineRef.current?.stepRackModule(delta)}
            onLevel={level => {
              setFilters(current => ({ ...current, level }));
              engineRef.current?.setRackLevel(level);
            }}
            onClose={() => engineRef.current?.exitRack()}
          />
        </div>
      )}

      {!isMobile && cell && popupAt && !transferFor && (
        <LocationPopup
          cell={cell}
          filters={filters}
          x={popupAt.x}
          y={popupAt.y}
          onClose={clearSelection}
          onSelectProduct={openProduct}
          onTransfer={item => setTransferFor({ cellId: cell.id, item })}
          onPrint={item => void printFor(item)}
          onFlyToLocation={flyToLocation}
          onOpenList={() => setListOpen(true)}
          onRack={() => engineRef.current?.enterRack(cell.id, cell.level)}
          onZoom={() => engineRef.current?.flyTo(cell.id)}
        />
      )}

      {sheetOpen && cell && (
        <BottomSheet open expanded={sheetExpanded} onToggle={() => setSheetExpanded(value => !value)} onClose={clearSelection}>
          <div className="px-4 pb-6">
            <h2 className="text-2xl font-bold">{cell.code}</h2>
            <p className="text-xs text-muted-foreground">
              Rua {cell.aisle} · módulo {cell.moduleIndex + 1} de {cell.moduleCount} · {cell.level === 0 ? 'Chão' : `Nível ${cell.level}`}
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-sm">
              <span className="w3d-pill">{cell.products} produtos</span>
              <span className="w3d-pill">{cell.units} unidades</span>
              {cell.requiresForklift && <span className="w3d-pill">Precisa de empilhador</span>}
            </div>
            <CurrentLocationContext.Provider value={cell.code}>
              {cell.items.slice(0, 10).map(item => (
                <ProductRow
                  key={item.productId}
                  item={item}
                  filters={filters}
                  onSelectProduct={openProduct}
                  onTransfer={item => setTransferFor({ cellId: cell.id, item })}
                  onPrint={item => void printFor(item)}
                  onFlyToLocation={flyToLocation}
                />
              ))}
            </CurrentLocationContext.Provider>
            <div className="mt-3 flex gap-2">
              <button type="button" className="min-h-11 flex-1 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground" onClick={() => setListOpen(true)}>
                Lista completa ({cell.products})
              </button>
              <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-sm" onClick={() => engineRef.current?.enterRack(cell.id, cell.level)}>
                Ver rack
              </button>
            </div>
          </div>
        </BottomSheet>
      )}

      {transferMode && transferFor && (
        <BottomSheet open transferMode expanded={false} onToggle={() => undefined} onClose={() => setTransferFor(null)}>
          <div className="px-4 pb-6">
            <QuickTransfer
              item={transferFor.item}
              originCode={cell?.code ?? transferFor.cellId}
              isMobile={isMobile}
              streets={streets}
              pending={pending}
              onTransfer={async (sets, destination) => {
                if (organizeActive) addToPlan(transferFor.item, transferFor.cellId, sets, destination);
                else await runTransfer(transferFor.item, transferFor.cellId, sets, destination);
              }}
              onClose={() => setTransferFor(null)}
            />
          </div>
        </BottomSheet>
      )}

      {!isMobile && transferFor && cell && (
        <div className="w3d-glass absolute right-2 top-16 z-40 w-[320px] rounded-xl p-3">
          <QuickTransfer
            item={transferFor.item}
            originCode={cell.code}
            isMobile={false}
            streets={streets}
            pending={pending}
            onTransfer={async (sets, destination) => {
              if (organizeActive) addToPlan(transferFor.item, transferFor.cellId, sets, destination);
              else await runTransfer(transferFor.item, transferFor.cellId, sets, destination);
            }}
            onClose={() => setTransferFor(null)}
          />
        </div>
      )}

      {product && (
        <div className={isMobile ? 'absolute inset-0 z-40 bg-background' : 'absolute right-2 top-16 z-40 w-[360px]'}>
          <ProductPanel
            product={product}
            filters={filters}
            isMobile={isMobile}
            onClose={() => {
              setProductId(null);
              setHighlight([]);
            }}
            onFlyToLocation={flyToLocation}
            onTransferColis={async args => {
              const ok = await transfer(
                [{ count_id: args.countId, quantity: args.quantity, location: args.to }],
                `Transferido coli ${args.colis}: ${product.name} ×${args.quantity} · ${args.from} → ${args.to}`,
              );
              if (ok) data.refresh();
            }}
            onPrint={async () => {
              const format = (localStorage.getItem('warehouse3d-label-format') as LabelFormat) || 'ql700';
              await printLabels(
                productColiLabels({ code: product.code, name: product.name, total_colis: product.totalColis }, { entryDate: product.lastEntryAt }),
                format,
                `etiquetas-${product.code}.pdf`,
              );
            }}
          />
        </div>
      )}

      <FiltersDrawer
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        filters={filters}
        onChange={setFilters}
        summary={summary}
        ranking={ranking}
        onShowAllIdle={() => {
          setFilters(current => ({ ...current, showIdle: true, colorMode: 'idle' }));
          setListOpen(true);
        }}
      />

      <div className="absolute bottom-28 left-2 z-40">
        <LegendPanel open={legendOpen} onClose={() => setLegendOpen(false)} mode={filters.colorMode} />
      </div>

      {organizeActive && (
        <div className="absolute left-2 top-16 z-30 w-[300px] max-w-[calc(100vw-16px)]">
          <OrganizePanel
            moves={plan}
            applying={pending}
            onRemove={id => setPlan(current => current.filter(move => move.id !== id))}
            onClear={() => setPlan([])}
            onApply={() => void applyPlan()}
            onDiscard={() => setPlan([])}
          />
        </div>
      )}

      <FullListDialog
        open={listOpen}
        onOpenChange={setListOpen}
        cells={displayCells}
        zones={displayZones}
        filters={filters}
        onSelect={id => {
          engineRef.current?.flyTo(id);
          setSelected(id);
        }}
      />
    </div>
  );
}

export default Warehouse3DShell;
