import { useId, useState } from 'react';
import { Keyboard, Minus, Plus, X } from 'lucide-react';
import type { CellProduct } from '../types';

interface Props {
  item: CellProduct;
  originCode: string;
  isMobile: boolean;
  streets: { name: string; codes: string[] }[];
  pending: boolean;
  onTransfer(sets: number, destination: string): void;
  onClose(): void;
}

export function QuickTransfer({ item, originCode, isMobile, streets, pending, onTransfer, onClose }: Props) {
  const id = useId();
  const [quantity, setQuantity] = useState('1');
  const [destination, setDestination] = useState('');
  const [streetIndex, setStreetIndex] = useState(0);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState('');

  const normalize = (code: string) => code.trim().toUpperCase();
  const origin = normalize(originCode);
  const target = normalize(destination);
  const sets = Number(quantity);
  const street = streets[streetIndex] ?? streets[0];
  const knownCodes = streets.flatMap(entry => entry.codes);
  const canonicalDestination = knownCodes.find(code => normalize(code) === target);
  const productStock = new Set(item.chips.filter(chip => chip.quantity > 0).map(chip => normalize(chip.location)));

  function submit() {
    if (pending) return;
    if (!Number.isInteger(sets) || sets < 1 || sets > item.sets) {
      setError(`Escolha entre 1 e ${item.sets} conjuntos completos.`);
      return;
    }
    if (!canonicalDestination) {
      setError('Escolha uma localização de destino válida.');
      return;
    }
    if (target === origin) {
      setError('O destino tem de ser diferente da origem.');
      return;
    }
    setError('');
    onTransfer(sets, normalize(canonicalDestination));
  }

  const field = 'min-h-11 w-full rounded-lg border border-border bg-background px-3 text-[16px]';

  if (item.sets === 0) {
    return (
      <section aria-label="Transferir conjuntos" className="w3d-glass-strong rounded-2xl p-4 text-foreground">
        <p>Esta localização não tem um conjunto completo aqui</p>
        <p className="mt-1 text-sm text-muted-foreground">Use «Transferir este coli» no painel do produto para mover uma parte.</p>
        <button type="button" className="mt-4 min-h-11 rounded-lg border border-border px-4" onClick={onClose}>
          Fechar
        </button>
      </section>
    );
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={
        isMobile && typing
          ? 'w3d-glass-strong fixed inset-x-0 top-0 z-50 max-h-[100dvh] overflow-y-auto rounded-b-2xl p-4 text-foreground'
          : 'w3d-glass-strong rounded-2xl p-4 text-foreground'
      }
    >
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-semibold">
            Transferir conjuntos
          </h2>
          <p className="break-words">{item.name}</p>
          <p className="text-sm text-muted-foreground">
            {item.code} · Origem {originCode}
          </p>
        </div>
        <button type="button" className="w3d-icon-btn shrink-0" aria-label="Fechar transferência" onClick={onClose}>
          <X size={18} />
        </button>
      </header>

      <form
        noValidate
        className="space-y-4"
        aria-busy={pending}
        onSubmit={event => {
          event.preventDefault();
          submit();
        }}
      >
        {(!isMobile || typing) && (
          <label className="block space-y-1">
            <span>Localização destino (ex.: B4)</span>
            <input
              autoFocus={isMobile && typing}
              className={field}
              value={destination}
              autoCapitalize="characters"
              autoComplete="off"
              enterKeyHint="go"
              disabled={pending}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={event => {
                setDestination(event.target.value);
                setError('');
              }}
            />
          </label>
        )}

        {isMobile ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <span>Conjuntos completos</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="w3d-icon-btn"
                  aria-label="Diminuir quantidade"
                  disabled={pending || sets <= 1}
                  onClick={() => setQuantity(String(Math.max(1, sets - 1)))}
                >
                  <Minus size={18} />
                </button>
                <output aria-live="polite">
                  {quantity} de {item.sets}
                </output>
                <button
                  type="button"
                  className="w3d-icon-btn"
                  aria-label="Aumentar quantidade"
                  disabled={pending || sets >= item.sets}
                  onClick={() => setQuantity(String(Math.min(item.sets, sets + 1)))}
                >
                  <Plus size={18} />
                </button>
              </div>
            </div>

            <div className="flex gap-1 overflow-x-auto" aria-label="Escolher rua">
              {streets.map((entry, index) => (
                <button
                  key={entry.name}
                  type="button"
                  aria-pressed={street === entry}
                  disabled={pending}
                  className={`min-h-11 shrink-0 rounded-lg border px-3 ${street === entry ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}
                  onClick={() => setStreetIndex(index)}
                >
                  {entry.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-6 gap-2">
              {street?.codes.map(code => {
                const normalized = normalize(code);
                return (
                  <button
                    key={code}
                    type="button"
                    className={`w3d-key ${target === normalized ? 'ring-2 ring-primary' : ''}`}
                    disabled={pending || normalized === origin}
                    data-empty={!productStock.has(normalized) && normalized !== origin ? 'true' : undefined}
                    aria-label={`Destino ${code}`}
                    aria-pressed={target === normalized}
                    onClick={() => {
                      setDestination(code);
                      setError('');
                    }}
                  >
                    {/^Rua\s/i.test(street.name) ? code.replace(/^[A-Z]+/i, '') || code : code}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3"
              aria-expanded={typing}
              onClick={() => setTyping(value => !value)}
            >
              <Keyboard size={18} />
              {typing ? 'Fechar teclado' : 'Escrever localização'}
            </button>
          </>
        ) : (
          <label className="block space-y-1">
            <span>Conjuntos completos · de {item.sets}</span>
            <input
              type="number"
              min={1}
              max={item.sets}
              step={1}
              required
              className={field}
              value={quantity}
              disabled={pending}
              onChange={event => {
                setQuantity(event.target.value);
                setError('');
              }}
            />
          </label>
        )}

        {error && (
          <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-lg bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
        >
          {pending ? 'A transferir…' : isMobile ? `Transferir ${quantity} → ${target || 'destino'}` : 'Transferir'}
        </button>
      </form>
    </section>
  );
}

export default QuickTransfer;
