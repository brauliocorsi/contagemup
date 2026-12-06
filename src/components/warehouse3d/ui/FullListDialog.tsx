import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { normalize } from '../lib/search';
import type { CellVisual, FiltersState, ZoneVisual } from '../types';

interface Props {
  open: boolean;
  onOpenChange(v: boolean): void;
  cells: CellVisual[];
  zones: ZoneVisual[];
  filters: FiltersState;
  onSelect(cellId: string): void;
}

type SortKey = 'product' | 'code' | 'colis' | 'units' | 'idle';

interface Row {
  key: string;
  cellId: string;
  location: string;
  product: string;
  code: string;
  colis: string;
  colisCount: number;
  units: number;
  idle: number | null;
}

const collator = new Intl.Collator('pt-PT', { numeric: true, sensitivity: 'base' });

/** Item-by-item list of everything in the warehouse, sortable and filterable. */
export function FullListDialog({ open, onOpenChange, cells, zones, filters, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({ key: 'product', direction: 'asc' });

  const rows = useMemo(() => {
    const flattened: Row[] = [];
    for (const location of [...cells, ...zones]) {
      for (const [index, item] of location.items.entries()) {
        flattened.push({
          key: `${location.id}-${item.productId}-${index}`,
          cellId: location.id,
          location: location.code,
          product: item.name,
          code: item.code,
          colis: item.colisHere.map(coli => `${coli}/${item.totalColis}`).join(' · '),
          colisCount: item.colisHere.length,
          units: item.unitsHere,
          idle: item.idleDays,
        });
      }
    }
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    const activeKey: SortKey = sort.key === 'idle' && !filters.showIdle ? 'product' : sort.key;

    return flattened
      .filter(row => {
        const text = normalize(`${row.product} ${row.code} ${row.location} ${row.colis}`);
        return terms.every(term => text.includes(term));
      })
      .sort((a, b) => {
        if (activeKey === 'idle') {
          if (a.idle === null && b.idle !== null) return 1;
          if (a.idle !== null && b.idle === null) return -1;
        }
        let comparison = 0;
        switch (activeKey) {
          case 'product':
            comparison = collator.compare(a.product, b.product);
            break;
          case 'code':
            comparison = collator.compare(a.code, b.code);
            break;
          case 'colis':
            comparison = a.colisCount - b.colisCount || collator.compare(a.colis, b.colis);
            break;
          case 'units':
            comparison = a.units - b.units;
            break;
          case 'idle':
            comparison = (a.idle ?? 0) - (b.idle ?? 0);
            break;
        }
        return comparison * (sort.direction === 'asc' ? 1 : -1) || collator.compare(a.location, b.location);
      });
  }, [cells, zones, query, sort, filters.showIdle]);

  const changeSort = (key: SortKey) =>
    setSort(previous => ({ key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc' }));

  const selectRow = (cellId: string) => {
    onSelect(cellId);
    onOpenChange(false);
  };

  const heading = (key: SortKey, label: string) => {
    const active = sort.key === key && (key !== 'idle' || filters.showIdle);
    return (
      <th scope="col" className="px-3 text-left" aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className="min-h-10 whitespace-nowrap font-semibold" onClick={() => changeSort(key)}>
          {label}
          {active && <span aria-hidden="true">{sort.direction === 'asc' ? ' ↑' : ' ↓'}</span>}
        </button>
      </th>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-24px)] max-w-5xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Lista completa do armazém</DialogTitle>
          <DialogDescription>Filtre os produtos e selecione uma linha para abrir a localização.</DialogDescription>
        </DialogHeader>

        <div className="space-y-1">
          <label htmlFor="w3d-full-list-search" className="text-sm font-medium">
            Filtrar produtos e localizações
          </label>
          <input
            id="w3d-full-list-search"
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Produto, código ou localização"
            className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-[16px] text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          />
        </div>

        <p className="text-sm text-muted-foreground" aria-live="polite">
          {rows.length} {rows.length === 1 ? 'resultado' : 'resultados'}
        </p>

        <div className="min-h-0 flex-1 overflow-auto">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <caption className="sr-only">Produtos por localização</caption>
              <thead className="border-b border-border bg-muted">
                <tr>
                  {heading('product', 'Produto')}
                  {heading('code', 'Código')}
                  <th scope="col" className="px-3 py-3 text-left font-semibold">
                    Localização
                  </th>
                  {heading('colis', 'Colis')}
                  {heading('units', 'Unidades')}
                  {filters.showIdle && heading('idle', 'Dias parado')}
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr
                    key={row.key}
                    className="cursor-pointer border-b border-border/40 hover:bg-accent/50 focus-within:bg-accent/50"
                    onClick={() => selectRow(row.cellId)}
                  >
                    <td className="max-w-sm break-words px-3 py-2">
                      <button
                        type="button"
                        className="min-h-10 w-full break-words text-left font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                        onClick={event => {
                          event.stopPropagation();
                          selectRow(row.cellId);
                        }}
                        aria-label={`Abrir ${row.location}: ${row.product}`}
                      >
                        {row.product}
                      </button>
                    </td>
                    <td className="break-words px-3 py-2">{row.code}</td>
                    <td className="px-3 py-2 font-medium">{row.location}</td>
                    <td className="px-3 py-2">{row.colis || '—'}</td>
                    <td className="px-3 py-2 tabular-nums">{row.units}</td>
                    {filters.showIdle && <td className="px-3 py-2 tabular-nums">{row.idle ?? '—'}</td>}
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={filters.showIdle ? 6 : 5} className="px-3 py-8 text-center text-muted-foreground">
                      Nenhum produto encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default FullListDialog;
