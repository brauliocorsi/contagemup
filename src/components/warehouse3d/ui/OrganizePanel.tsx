export interface OrganizeMove {
  id: string;
  productId: string;
  code: string;
  name: string;
  from: string;
  to: string;
  sets: number;
  n: number;
  status: 'pending' | 'applied' | 'failed';
  error?: string;
}

interface Props {
  moves: OrganizeMove[];
  applying: boolean;
  onRemove(id: string): void;
  onClear(): void;
  onApply(): void;
  onDiscard(): void;
}

const STATUS_LABELS: Record<OrganizeMove['status'], string> = {
  pending: 'Pendente',
  applied: 'Aplicado',
  failed: 'Falhou',
};

/** The simulated reorganization plan. It only ever lives on this device. */
export function OrganizePanel({ moves, applying, onRemove, onClear, onApply, onDiscard }: Props) {
  return (
    <section aria-label="Plano de organização" aria-busy={applying} className="w3d-glass-strong max-h-[70dvh] overflow-y-auto rounded-2xl p-4 text-foreground">
      <h2 className="text-lg font-semibold">Plano de organização</h2>
      <p className="mt-1 text-sm text-muted-foreground">{moves.length} mudanças simuladas</p>

      {!moves.length && <p className="my-4 text-sm text-muted-foreground">Ainda não há mudanças no plano. Escolha um produto numa célula e toque em «Mover».</p>}

      <ul className="my-4 space-y-3">
        {moves.map(move => (
          <li key={move.id} className="rounded-xl border border-border/40 p-3">
            <p className="break-words font-medium">{move.name}</p>
            <p className="break-words text-sm text-muted-foreground">{move.code}</p>
            <p className="mt-1 font-semibold">
              {move.from} → {move.to}
            </p>
            <p className="text-sm">{move.sets} conjuntos completos</p>
            <p className={`mt-1 text-sm ${move.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}`}>
              {STATUS_LABELS[move.status]}
              {move.status === 'failed' && move.error ? `: ${move.error}` : ''}
            </p>
            <button
              type="button"
              disabled={applying}
              className="mt-2 min-h-10 rounded-lg border border-border px-3 disabled:opacity-50"
              onClick={() => onRemove(move.id)}
            >
              Remover
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={applying || !moves.some(move => move.status === 'pending')}
          className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground disabled:opacity-50"
          onClick={onApply}
        >
          {applying ? 'A aplicar…' : 'Aplicar tudo'}
        </button>
        <button
          type="button"
          disabled={applying || !moves.length}
          className="min-h-11 rounded-lg border border-border px-4 disabled:opacity-50"
          onClick={onClear}
        >
          Limpar plano
        </button>
        <button type="button" disabled={applying} className="min-h-11 rounded-lg border border-border px-4" onClick={onDiscard}>
          Descartar
        </button>
      </div>
    </section>
  );
}

export default OrganizePanel;
