import { createContext, useContext } from 'react';
import { ArrowLeftRight, Printer } from 'lucide-react';
import type { CellProduct, FiltersState } from '../types';

interface Props {
  item: CellProduct;
  filters: FiltersState;
  dense?: boolean;
  onSelectProduct(productId: string): void;
  onTransfer(item: CellProduct): void;
  onPrint(item: CellProduct): void;
  onFlyToLocation(code: string): void;
}

/** Tells ProductRow which location is being shown, so its own coli chips stay plain. */
export const CurrentLocationContext = createContext<string | null>(null);

export function ProductRow({ item, filters, dense = false, onSelectProduct, onTransfer, onPrint, onFlyToLocation }: Props) {
  const currentLocation = useContext(CurrentLocationContext);
  const totalUnits = item.chips.reduce((sum, chip) => sum + chip.quantity, 0);

  return (
    <article className={`min-w-0 border-b border-border/40 last:border-b-0 ${dense ? 'py-3' : 'py-4'}`}>
      <button
        type="button"
        className="min-h-10 w-full min-w-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        onClick={() => onSelectProduct(item.productId)}
        aria-label={`Ver produto ${item.name}`}
      >
        <span className="block break-words font-semibold text-foreground">{item.name}</span>
        <span className="block break-words text-xs text-muted-foreground">{item.code}</span>
      </button>

      <p className="mt-1 font-semibold text-primary">{item.sets} conjuntos completos</p>
      <p className="text-sm text-muted-foreground">
        {item.unitsHere} colis aqui · {totalUnits} no total
      </p>

      <div className="mt-2 flex flex-wrap gap-1">
        {item.chips.map((chip, index) => {
          const label = `${chip.colis}/${item.totalColis} ${chip.location}`;
          const isLocal =
            currentLocation !== null &&
            chip.location.trim().toLocaleUpperCase('pt-PT') === currentLocation.trim().toLocaleUpperCase('pt-PT');
          const key = `${chip.colis}-${chip.location}-${index}`;
          return isLocal || currentLocation === null ? (
            <span key={key} className="w3d-chip min-h-10">
              {label}
            </span>
          ) : (
            <button
              key={key}
              type="button"
              className="w3d-chip min-h-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              aria-label={`Ir para ${chip.location}, coli ${chip.colis} de ${item.totalColis}`}
              onClick={() => onFlyToLocation(chip.location)}
            >
              {label}
            </button>
          );
        })}
      </div>

      {filters.showIdle && item.idleDays !== null && (
        <p className="mt-2 text-xs text-muted-foreground">
          {item.idleBasis === 'entrada' ? 'Entrada há' : 'Parado há'} {item.idleDays} dias
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-destructive">{item.belowMinimum ? 'abaixo do mínimo' : null}</span>
        <div className="flex gap-2">
          <button type="button" className="w3d-icon-btn" aria-label={`Imprimir etiquetas de ${item.name}`} onClick={() => onPrint(item)}>
            <Printer className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="w3d-icon-btn disabled:opacity-40"
            aria-label={`Transferir ${item.name}`}
            disabled={item.sets === 0}
            title={item.sets === 0 ? 'Sem conjuntos completos aqui. Abra o produto para transferir um coli.' : 'Transferir conjuntos completos'}
            onClick={() => onTransfer(item)}
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

export default ProductRow;
