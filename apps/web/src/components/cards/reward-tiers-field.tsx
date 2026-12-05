'use client';

import { Plus, X } from 'lucide-react';

import { MAX_EXTRA_REWARDS } from '@sellio/domain';

export interface RewardTierDraft {
  points: string;
  description: string;
}

/** Solo las filas completas se guardan: así el autoguardado no falla mientras se escribe. */
export function completeTiers(drafts: RewardTierDraft[]): { points: number; description: string }[] {
  return drafts
    .map((d) => ({ points: Number(d.points), description: d.description.trim() }))
    .filter((d) => Number.isInteger(d.points) && d.points > 0 && d.description.length > 0);
}

const input: React.CSSProperties = {
  background: 'var(--cb-input)',
  border: '1px solid rgba(var(--cb-fg-rgb),0.12)',
  borderRadius: 7,
  padding: '8px 10px',
  fontFamily: 'Space Grotesk,sans-serif',
  fontSize: 12,
  color: 'var(--cb-fg)',
  outline: 'none',
  minWidth: 0,
};

/**
 * Premios además del principal, para tarjetas de puntos: "150 puntos: un
 * desayuno". El cliente decide en la caja si canjea uno barato o sigue juntando.
 */
export function RewardTiersField({
  value,
  onChange,
  basePoints,
  error,
}: {
  value: RewardTierDraft[];
  onChange: (next: RewardTierDraft[]) => void;
  basePoints: number;
  error?: string;
}) {
  const update = (i: number, patch: Partial<RewardTierDraft>) =>
    onChange(value.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const lastPoints = Math.max(basePoints, ...value.map((t) => Number(t.points) || 0));

  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, color: 'var(--cb-muted)', marginBottom: 5, fontWeight: 500 }}>Más premios</div>
      <div style={{ fontSize: 10, color: 'var(--cb-subtle)', lineHeight: 1.5, marginBottom: 8 }}>
        Premios más grandes por más puntos. El cliente elige si canjea el primero o sigue juntando.
      </div>
      {value.map((t, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 6, alignItems: 'center' }}>
          <input
            aria-label={`Puntos del premio ${i + 2}`}
            type="number"
            min={basePoints + 1}
            inputMode="numeric"
            placeholder={String(basePoints + 50)}
            value={t.points}
            onChange={(e) => update(i, { points: e.target.value })}
            style={{ ...input, width: 70, flex: 'none' }}
          />
          <input
            aria-label={`Qué se lleva con el premio ${i + 2}`}
            placeholder="Desayuno completo"
            maxLength={80}
            value={t.description}
            onChange={(e) => update(i, { description: e.target.value })}
            style={{ ...input, flex: 1 }}
          />
          <button
            type="button"
            aria-label={`Quitar premio ${i + 2}`}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            style={{ background: 'none', border: 'none', color: 'var(--cb-muted)', cursor: 'pointer', padding: 6, display: 'flex' }}
          >
            <X size={14} />
          </button>
        </div>
      ))}
      {value.length < MAX_EXTRA_REWARDS && (
        <button
          type="button"
          onClick={() => onChange([...value, { points: String(lastPoints + 50), description: '' }])}
          style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: '1px dashed rgba(var(--cb-fg-rgb),0.2)', borderRadius: 7, padding: '7px 10px', width: '100%', fontSize: 12, color: 'var(--cb-fg)', cursor: 'pointer', fontFamily: 'Space Grotesk,sans-serif' }}
        >
          <Plus size={12} /> Agregar premio
        </button>
      )}
      {error && <span style={{ fontSize: 10, color: '#F87171', display: 'block', marginTop: 3 }}>{error}</span>}
    </div>
  );
}
