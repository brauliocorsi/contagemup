import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import type { ProductIndex } from '../types';
import { search, type SearchHit } from '../lib/search';

interface Props {
  products: ProductIndex[];
  locationCodes: string[];
  onPick(hit: SearchHit): void;
  placeholder?: string;
  autoFocus?: boolean;
}

export function SearchBox({ products, locationCodes, onPick, placeholder = 'Produto, código, medida ou localização', autoFocus = false }: Props) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [settledQuery, setSettledQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const searchProducts = useMemo(() => products.map(({ id, code, name, barcodes }) => ({ id, code, name, barcodes })), [products]);
  const locations = useMemo(() => locationCodes.map(code => ({ code })), [locationCodes]);
  const productMap = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSettledQuery(query), 150);
    return () => window.clearTimeout(timer);
  }, [query]);

  const hits = useMemo(() => search(settledQuery, searchProducts, locations), [settledQuery, searchProducts, locations]);
  const ready = query === settledQuery && query.trim().length > 0;
  const visible = open && ready;

  useEffect(() => {
    setActive(hits.length ? 0 : -1);
  }, [hits]);

  useEffect(() => {
    if (visible && active >= 0) {
      listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [active, visible]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  const pick = (hit: SearchHit) => {
    setOpen(false);
    setActive(-1);
    onPick(hit);
  };

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <div className="flex min-h-11 items-center gap-2 rounded-xl border border-border/40 bg-background/50 px-3">
        <Search className="shrink-0 text-muted-foreground" size={18} aria-hidden="true" />
        <input
          autoFocus={autoFocus}
          role="combobox"
          aria-label="Pesquisar produto ou localização"
          aria-autocomplete="list"
          aria-expanded={visible}
          aria-controls={`${id}-suggestions`}
          aria-activedescendant={visible && active >= 0 && hits[active] ? `${id}-option-${active}` : undefined}
          value={query}
          placeholder={placeholder}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent py-2 text-[16px] text-foreground outline-none placeholder:text-muted-foreground"
          onFocus={() => setOpen(true)}
          onChange={event => {
            setQuery(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              return;
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen(true);
              if (!ready || !hits.length) return;
              const delta = event.key === 'ArrowDown' ? 1 : -1;
              setActive(index => {
                if (!visible || index < 0) return delta > 0 ? 0 : hits.length - 1;
                return (index + delta + hits.length) % hits.length;
              });
            }
            if (event.key === 'Enter' && visible && hits[active]) {
              event.preventDefault();
              pick(hits[active]);
            }
          }}
        />
      </div>

      {visible && (
        <div className="w3d-glass-strong absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-xl text-foreground">
          <ul
            ref={listRef}
            id={`${id}-suggestions`}
            role="listbox"
            aria-label="Sugestões de pesquisa"
            className="max-h-80 overflow-y-auto overscroll-contain p-1"
          >
            {hits.map((hit, index) => {
              const product = hit.kind === 'product' ? productMap.get(hit.id) : undefined;
              return (
                <li
                  key={hit.kind === 'location' ? `l-${hit.code}` : `p-${hit.id}`}
                  id={`${id}-option-${index}`}
                  role="option"
                  aria-selected={active === index}
                  data-index={index}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${
                    active === index ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
                  }`}
                  onPointerDown={event => {
                    if (event.pointerType === 'mouse') event.preventDefault();
                  }}
                  onMouseMove={() => setActive(index)}
                  onClick={() => pick(hit)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-medium">{hit.kind === 'location' ? hit.code : product?.code}</span>
                    {product && <span className="block break-words text-sm text-muted-foreground">{product.name}</span>}
                  </span>
                  <span className="w3d-pill shrink-0">{hit.kind === 'location' ? 'localização' : 'produto'}</span>
                </li>
              );
            })}
          </ul>
          {!hits.length && (
            <p role="status" className="px-4 pb-4 pt-2 text-sm text-muted-foreground">
              Sem resultados para {settledQuery}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default SearchBox;
