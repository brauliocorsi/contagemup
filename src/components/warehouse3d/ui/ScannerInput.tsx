import { useId, useMemo, useRef, useState } from 'react';
import { ScanBarcode, X } from 'lucide-react';
import type { ProductIndex } from '../types';
import { search, type SearchHit } from '../lib/search';

interface Props {
  products: ProductIndex[];
  locationCodes: string[];
  onPick(hit: SearchHit): void;
  onClose(): void;
}

export function ScannerInput({ products, locationCodes, onPick, onClose }: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');

  const searchProducts = useMemo(() => products.map(({ id, code, name, barcodes }) => ({ id, code, name, barcodes })), [products]);
  const locations = useMemo(() => locationCodes.map(code => ({ code })), [locationCodes]);

  return (
    <section
      className="w3d-glass-strong rounded-2xl p-3 text-foreground"
      aria-labelledby={`${id}-title`}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
          <ScanBarcode aria-hidden="true" size={20} />
          Leitor de código de barras
        </h2>
        <button type="button" className="w3d-icon-btn" aria-label="Fechar leitor" onClick={onClose}>
          <X aria-hidden="true" size={20} />
        </button>
      </div>

      <form
        onSubmit={event => {
          event.preventDefault();
          const value = query.trim();
          if (!value) return;
          const hit = search(value, searchProducts, locations)[0];
          if (hit) {
            const product = hit.kind === 'product' ? products.find(item => item.id === hit.id) : undefined;
            setMessage(hit.kind === 'location' ? `Localização: ${hit.code}` : `Produto: ${product?.code ?? value} — ${product?.name ?? ''}`);
          } else {
            setMessage(`Sem resultados para ${value}`);
          }
          setQuery('');
          inputRef.current?.focus();
          if (hit) onPick(hit);
        }}
      >
        <label htmlFor={`${id}-input`} className="sr-only">
          Código de barras
        </label>
        <input
          ref={inputRef}
          id={`${id}-input`}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Leia um código de barras"
          aria-describedby={`${id}-status`}
          className="min-h-11 w-full rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </form>
      <p id={`${id}-status`} role="status" aria-live="polite" className="mt-2 break-words text-sm text-muted-foreground">
        {message || 'Leia um código e prima Enter. Pode continuar a ler outros códigos.'}
      </p>
    </section>
  );
}

export default ScannerInput;
