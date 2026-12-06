import { useEffect, useId, useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { LabelFormat } from '@/lib/scanner/labels';
import type { FiltersState, ProductIndex } from '../types';
import { LabelFormatPicker } from './LabelFormatPicker';

interface Props {
  product: ProductIndex;
  filters: FiltersState;
  isMobile: boolean;
  onClose(): void;
  onFlyToLocation(code: string): void;
  onTransferColis(args: { colis: number; countId: string; quantity: number; from: string; to: string }): void;
  onPrint(): void;
}

interface Selection {
  colis: number;
  countId: string;
  from: string;
  maximum: number;
}

export function ProductPanel({ product, filters, isMobile, onClose, onFlyToLocation, onTransferColis, onPrint }: Props) {
  const id = useId();
  const [format, setFormat] = useState<LabelFormat>('ql700');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [destination, setDestination] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setSelection(null);
    setQuantity('1');
    setDestination('');
    setError('');
  }, [product.id]);

  function submit() {
    if (!selection) return;
    const row = product.perColis
      .find(entry => entry.colis === selection.colis)
      ?.rows.find(entry => entry.countId === selection.countId && entry.location === selection.from);
    const amount = Number(quantity);
    const to = destination.trim().toUpperCase();

    if (!row || !Number.isInteger(amount) || amount < 1 || amount > row.quantity) {
      setError('Indique uma quantidade válida para o stock disponível.');
      return;
    }
    if (!to) {
      setError('Indique a localização de destino.');
      return;
    }
    if (to === selection.from.trim().toUpperCase()) {
      setError('O destino tem de ser diferente da origem.');
      return;
    }

    onTransferColis({ colis: selection.colis, countId: selection.countId, quantity: amount, from: selection.from, to });
    setSelection(null);
    setError('');
  }

  const field = 'min-h-11 w-full rounded-lg border border-border bg-background px-3 text-[16px]';

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={`w3d-glass-strong max-h-[85dvh] overflow-y-auto rounded-2xl p-4 text-foreground ${isMobile ? 'w-full' : 'w-[400px] max-w-full'}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="break-words text-lg font-semibold">
            {product.name}
          </h2>
          <p className="break-words text-sm text-muted-foreground">{product.code}</p>
        </div>
        <button type="button" className="w3d-icon-btn shrink-0" aria-label="Fechar produto" onClick={onClose}>
          <X size={18} />
        </button>
      </header>

      <dl className="my-4 grid grid-cols-3 gap-3">
        {[
          ['Conjuntos completos', product.sets],
          ['Unidades (colis)', product.units],
          ['Localizações', product.locations.length],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <p className="text-sm text-muted-foreground">
        Produto de {product.totalColis} colis: 1 conjunto = 1 de cada coli · {product.orphans} colis soltos (órfãos)
      </p>

      {filters.showIdle && product.idleDays !== null && (
        <p className="mt-2 text-sm text-muted-foreground">
          {product.idleBasis === 'entrada' ? 'Entrada há' : 'Parado há'} {product.idleDays} dias
        </p>
      )}

      <div className="my-4 space-y-2">
        <LabelFormatPicker value={format} onChange={setFormat} />
        <button type="button" className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3" onClick={onPrint}>
          <Printer size={18} />
          Imprimir etiquetas
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" aria-label="Localizações">
        {product.locations.map(location => (
          <button key={location.code} type="button" className="w3d-chip min-h-10" onClick={() => onFlyToLocation(location.code)}>
            {location.code} · {location.units} unidades
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {product.perColis.map(coli => (
          <section key={coli.colis} className="border-t border-border/40 pt-3">
            <h3 className="font-semibold">
              Coli {coli.colis}/{product.totalColis}
            </h3>
            <ul className="space-y-2">
              {coli.rows.map(row => (
                <li key={`${row.countId}:${row.location}`} className="flex flex-wrap items-center justify-between gap-2">
                  <button type="button" className="w3d-chip min-h-10" onClick={() => onFlyToLocation(row.location)}>
                    {row.location} · {row.quantity} unidades
                  </button>
                  <button
                    type="button"
                    disabled={row.quantity < 1}
                    className="min-h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-50"
                    onClick={() => {
                      setSelection({ colis: coli.colis, countId: row.countId, from: row.location, maximum: row.quantity });
                      setQuantity('1');
                      setDestination('');
                      setError('');
                    }}
                  >
                    Transferir este coli
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {selection && (
        <form
          noValidate
          className="mt-4 space-y-3 rounded-xl border border-border p-3"
          onSubmit={event => {
            event.preventDefault();
            submit();
          }}
        >
          <h3 className="font-semibold">
            Transferir coli {selection.colis} de {selection.from}
          </h3>
          <label className="block space-y-1">
            <span>Quantidade</span>
            <input
              type="number"
              min={1}
              max={selection.maximum}
              step={1}
              className={field}
              value={quantity}
              onChange={event => {
                setQuantity(event.target.value);
                setError('');
              }}
            />
          </label>
          <label className="block space-y-1">
            <span>Localização destino</span>
            <input
              className={field}
              value={destination}
              autoCapitalize="characters"
              autoComplete="off"
              onChange={event => {
                setDestination(event.target.value);
                setError('');
              }}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">
              Transferir
            </button>
            <button type="button" className="min-h-11 rounded-lg border border-border px-4" onClick={() => setSelection(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export default ProductPanel;
