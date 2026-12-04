import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { TrendingUp, Users, Zap, Gift, Clock, BarChart2, ShoppingCart, Lock } from 'lucide-react';

import { createClient } from '@sellio/db/server';
import { SupabaseOrganizationRepository } from '@sellio/db/repositories';
import { hasEliteFeatures } from '@/lib/plans';
import { getEffectiveTier } from '@/lib/trial';

import { loadAnalytics } from '@/lib/analytics/compute';
import { ReloadButton } from '@/components/dashboard/reload-button';

export const metadata: Metadata = { title: 'Analíticas' };

// Un solo tono en pasos de opacidad: el coral marca el canal principal, el resto en crema.
const SOURCE_COLORS: Record<string, string> = {
  checkin: '#E8341A',
  manual: 'rgb(var(--fg) / 0.7)',
  referral: 'rgb(var(--fg) / 0.5)',
  admin: 'rgb(var(--fg) / 0.35)',
  import: 'rgb(var(--fg) / 0.2)',
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function pct(part: number, total: number): string {
  if (total === 0) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function KpiCard({
  label, value, sub, highlight = false,
}: {
  label: string; value: string; sub?: string; highlight?: boolean;
}) {
  return (
    <div style={{
      background: 'rgb(var(--surface-2))',
      borderRadius: 16,
      padding: '20px 22px',
      border: `1px solid ${highlight ? 'rgba(232,52,26,0.25)' : 'rgb(var(--border) / 0.06)'}`,
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
    }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'rgb(var(--muted))' }}>
        {label}
      </div>
      <div style={{ fontSize: 30, fontWeight: 900, color: highlight ? '#E8341A' : 'rgb(var(--fg))', fontFamily: 'Syne, sans-serif', lineHeight: 1 }}>
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: 11, color: 'rgb(var(--muted))', fontWeight: 500 }}>{sub}</div>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={{ fontSize: 11, fontWeight: 700, color: 'rgb(var(--muted))', marginBottom: 14 }}>
      {children}
    </h2>
  );
}

function BarChart({
  data, color = '#E8341A', height = 90, showLabels = true, sparse = false,
}: {
  data: { label: string; value: number }[];
  color?: string;
  height?: number;
  showLabels?: boolean;
  sparse?: boolean;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: height + (showLabels ? 18 : 0) }}>
      {data.map((d, i) => {
        const showLabel = showLabels && (!sparse || i % Math.ceil(data.length / 8) === 0 || i === data.length - 1);
        return (
          <div
            key={d.label}
            style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, height: '100%', justifyContent: 'flex-end' }}
          >
            <div
              title={`${d.label}: ${d.value}`}
              style={{
                width: '100%',
                height: `${Math.max(d.value > 0 ? 4 : 0, (d.value / max) * height)}px`,
                background: d.value > 0 ? color : 'rgb(var(--border) / 0.04)',
                borderRadius: '3px 3px 0 0',
                transition: 'height 0.2s',
              }}
            />
            {showLabels && (
              <span style={{ fontSize: 8, color: showLabel ? 'rgb(var(--muted))' : 'transparent', whiteSpace: 'nowrap' }}>
                {d.label}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SourceBar({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const width = total === 0 ? 0 : Math.max(2, (value / total) * 100);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
      <div style={{ width: 80, fontSize: 11, color: 'rgb(var(--muted))', fontWeight: 500, flexShrink: 0 }}>{label}</div>
      <div style={{ flex: 1, height: 6, background: 'rgb(var(--border) / 0.05)', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ width: `${width}%`, height: '100%', background: color, borderRadius: 3 }} />
      </div>
      <div style={{ width: 36, fontSize: 11, color: 'rgb(var(--fg))', fontWeight: 600, textAlign: 'right' }}>{value}</div>
    </div>
  );
}

// ── Locked view (free / basic) ────────────────────────────────────────────────

function LockedAnalytics() {
  const previews = [
    { label: 'Total miembros', value: '—' },
    { label: 'Nuevos este mes', value: '—' },
    { label: 'Check-ins este mes', value: '—' },
    { label: 'Puntos otorgados', value: '—' },
    { label: 'Canjes completados', value: '—' },
    { label: 'Tasa de actividad', value: '—' },
  ];
  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 0 48px' }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-4xl">
          Analíticas
        </h1>
        <p style={{ color: 'rgb(var(--muted))', fontSize: 14, fontWeight: 500, marginTop: 6 }}>
          Datos en tiempo real de tu programa de lealtad
        </p>
      </div>

      {/* Upgrade banner */}
      <div style={{
        background: 'rgb(var(--surface-2))',
        border: '1px solid rgba(232,52,26,0.3)',
        borderRadius: 20,
        padding: '28px 32px',
        marginBottom: 28,
        display: 'flex',
        alignItems: 'center',
        gap: 20,
      }}>
        <div style={{
          width: 48, height: 48, borderRadius: 14, background: 'rgba(232,52,26,0.15)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <BarChart2 size={22} color="#E8341A" />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'rgb(var(--fg))', marginBottom: 4 }}>
            Disponible en Plan Elite y Enterprise
          </div>
          <div style={{ fontSize: 13, color: 'rgb(var(--muted))', lineHeight: 1.5 }}>
            Desbloquea analíticas completas: picos de actividad por hora, tendencias de clientes, métricas por tarjeta y más.
          </div>
        </div>
        <div style={{
          background: '#E8341A', color: '#fff', fontSize: 12, fontWeight: 800,
          padding: '10px 20px', borderRadius: 10, whiteSpace: 'nowrap', flexShrink: 0,
        }}>
          Actualizar plan
        </div>
      </div>

      {/* Blurred preview */}
      <div style={{ position: 'relative', userSelect: 'none', pointerEvents: 'none' }}>
        <div style={{ filter: 'blur(6px)', opacity: 0.4 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
            {previews.map((p) => (
              <KpiCard key={p.label} label={p.label} value={p.value} />
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div style={{ background: 'rgb(var(--surface-2))', borderRadius: 16, padding: '20px 22px', border: '1px solid rgb(var(--border) / 0.06)', height: 160 }} />
            <div style={{ background: 'rgb(var(--surface-2))', borderRadius: 16, padding: '20px 22px', border: '1px solid rgb(var(--border) / 0.06)', height: 160 }} />
          </div>
        </div>
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgb(var(--bg) / 0.8)', border: '1px solid rgb(var(--border) / 0.1)', borderRadius: 10, padding: '10px 18px' }}>
            <Lock size={14} color="rgb(var(--muted))" />
            <span style={{ fontSize: 12, color: 'rgb(var(--muted))', fontWeight: 600 }}>Requiere Plan Elite</span>
          </div>
        </div>
      </div>

      {/* Feature list */}
      <div style={{ marginTop: 28 }}>
        <SectionTitle>Qué incluye</SectionTitle>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
          {[
            { icon: Users, label: 'Total de clientes y nuevos por mes' },
            { icon: Clock, label: 'Picos de actividad por hora del día' },
            { icon: Zap, label: 'Check-ins y puntos otorgados en tiempo real' },
            { icon: Gift, label: 'Canjes completados y tasa de conversión' },
            { icon: TrendingUp, label: 'Tendencia de miembros en 30 días' },
            { icon: BarChart2, label: 'Estadísticas por tarjeta de lealtad' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgb(var(--surface))', borderRadius: 10, padding: '12px 14px', border: '1px solid rgb(var(--border) / 0.05)' }}>
              <Icon size={14} color="#E8341A" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: 12, color: 'rgb(var(--muted))', fontWeight: 500 }}>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Enterprise sales section ──────────────────────────────────────────────────

function EnterpriseSection({ isEnterprise }: { isEnterprise: boolean }) {
  return (
    <div style={{ marginTop: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <SectionTitle>Integración de ventas</SectionTitle>
        <div style={{
          fontSize: 12, fontWeight: 600, 
          background: isEnterprise ? 'rgb(var(--fg) / 0.15)' : 'rgb(var(--border) / 0.06)',
          color: isEnterprise ? 'rgb(var(--fg))' : 'rgb(var(--muted))',
          border: `1px solid ${isEnterprise ? 'rgb(var(--fg) / 0.3)' : 'rgb(var(--border) / 0.08)'}`,
          borderRadius: 6, padding: '3px 8px', marginBottom: 14,
        }}>
          Enterprise
        </div>
      </div>

      {isEnterprise ? (
        /* Enterprise: show configuration UI */
        <div style={{ background: 'rgb(var(--surface-2))', borderRadius: 16, border: '1px solid rgb(var(--fg) / 0.2)', overflow: 'hidden' }}>
          {/* Header */}
          <div style={{ background: 'rgb(var(--fg) / 0.06)', borderBottom: '1px solid rgb(var(--fg) / 0.12)', padding: '18px 24px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <ShoppingCart size={18} color="rgb(var(--fg))" />
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'rgb(var(--fg))' }}>Integración POS / Ventas</div>
              <div style={{ fontSize: 12, color: 'rgb(var(--muted))', marginTop: 2 }}>Conecta tu sistema de punto de venta para rastrear ventas reales</div>
            </div>
          </div>
          <div style={{ padding: '24px' }}>
            {/* Pending configuration notice */}
            <div style={{ background: 'rgb(var(--fg) / 0.06)', border: '1px dashed rgb(var(--fg) / 0.25)', borderRadius: 12, padding: '20px 24px', marginBottom: 20, textAlign: 'center' }}>
              <div style={{ fontSize: 13, color: 'rgb(var(--muted))', marginBottom: 8 }}>
                Configura tu integración para empezar a registrar datos de ventas
              </div>
              <div style={{ fontSize: 11, color: 'rgb(var(--muted))' }}>
                Webhook URL disponible tras la configuración inicial
              </div>
            </div>

            {/* Metrics preview */}
            <div style={{ fontSize: 11, fontWeight: 700, color: 'rgb(var(--muted))', marginBottom: 12 }}>
              Métricas disponibles al integrar
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
              {[
                { label: 'Ticket promedio por visita', desc: 'Valor promedio de compra de clientes leales' },
                { label: 'Revenue por período', desc: 'Ingresos totales atribuibles al programa' },
                { label: 'Productos más canjeados', desc: 'Items con mayor correlación lealtad-compra' },
                { label: 'ROI del programa', desc: 'Costo del programa vs revenue generado' },
                { label: 'Frecuencia de compra', desc: 'Días promedio entre visitas por cliente' },
                { label: 'Cohort de retención', desc: 'Retención de clientes por mes de ingreso' },
              ].map(({ label, desc }) => (
                <div key={label} style={{ background: 'rgb(var(--surface))', borderRadius: 10, padding: '12px 14px', border: '1px solid rgb(var(--border) / 0.05)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'rgb(var(--fg))', marginBottom: 4 }}>{label}</div>
                  <div style={{ fontSize: 11, color: 'rgb(var(--muted))', lineHeight: 1.4 }}>{desc}</div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 20, display: 'flex', gap: 10 }}>
              <button style={{ flex: 1, background: '#D02B13', color: '#fff', fontSize: 13, fontWeight: 700, padding: '12px 0', borderRadius: 10, border: 'none', cursor: 'pointer' }}>
                Configurar integración
              </button>
              <button style={{ flex: 1, background: 'transparent', color: 'rgb(var(--muted))', fontSize: 13, fontWeight: 600, padding: '12px 0', borderRadius: 10, border: '1px solid rgb(var(--border) / 0.08)', cursor: 'pointer' }}>
                Ver documentación
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Elite: show locked enterprise preview */
        <div style={{ background: 'rgb(var(--surface))', borderRadius: 16, border: '1px solid rgb(var(--border) / 0.06)', overflow: 'hidden' }}>
          <div style={{ padding: '28px 32px', display: 'flex', gap: 20, alignItems: 'flex-start' }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12, background: 'rgb(var(--fg) / 0.08)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              border: '1px solid rgb(var(--fg) / 0.15)',
            }}>
              <ShoppingCart size={20} color="rgb(var(--fg))" />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'rgb(var(--fg))', marginBottom: 6 }}>
                Integración POS y seguimiento de ventas reales
              </div>
              <div style={{ fontSize: 13, color: 'rgb(var(--muted))', lineHeight: 1.6, marginBottom: 16 }}>
                Con el plan Enterprise conectas tu sistema de punto de venta para ver el impacto real de tu programa de lealtad en los ingresos — ticket promedio, ROI, frecuencia de compra y cohortes de retención.
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {['Ticket promedio', 'Revenue por período', 'ROI del programa', 'Cohort retención', 'Frecuencia de compra', 'Top productos'].map((f) => (
                  <span key={f} style={{ fontSize: 11, fontWeight: 600, color: 'rgb(var(--muted))', background: 'rgb(var(--border) / 0.04)', border: '1px solid rgb(var(--border) / 0.07)', borderRadius: 6, padding: '4px 10px' }}>
                    {f}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div style={{ borderTop: '1px solid rgb(var(--border) / 0.05)', padding: '16px 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: 'rgb(var(--muted))' }}>Contacta con el equipo de Sellio para activar Enterprise</span>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'rgb(var(--fg))', background: 'rgb(var(--fg) / 0.08)', border: '1px solid rgb(var(--fg) / 0.2)', borderRadius: 8, padding: '7px 16px', cursor: 'pointer' }}>
              Contactar ventas →
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default async function AnalyticsPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const org = await new SupabaseOrganizationRepository().findManagedBy(user.id);
  if (!org) redirect('/app/dashboard');

  // Plan gate
  // Elite, Enterprise o la prueba (Elite).
  const tier = getEffectiveTier(org);
  const hasAnalytics = hasEliteFeatures(tier);
  const isEnterprise = tier === 'enterprise';

  if (!hasAnalytics) {
    return (
      <div style={{ padding: '32px 24px' }}>
        <LockedAnalytics />
      </div>
    );
  }

  const now = new Date();
  // Si algo no carga, la pantalla lo dice: un fallo nunca se muestra como cero.
  let summary: Awaited<ReturnType<typeof loadAnalytics>>;
  try {
    summary = await loadAnalytics(db, org.id, now);
  } catch (err) {
    console.error('[analytics] load failed', err);
    return (
      <div className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-4xl">Analíticas</h1>
        <div role="alert" className="mt-6 rounded-xl border border-border/10 bg-surface p-5 text-sm text-fg">
          No pudimos cargar las analíticas de {org.name}, así que no mostramos cifras incompletas.{' '}
          <ReloadButton />
        </div>
      </div>
    );
  }
  const {
    totalMembers, newThisMonth, checkinsThisMonth, pointsIssuedThisMonth, redemptionsThisMonth,
    activeMembers, activityRate, totalCustomers, membersByDay, txByHour, txByDayOfWeek,
    sourceBreakdown: sourceRows, cardStats, cohorts,
  } = summary;

  // Total de movimientos de los últimos 30 días (suma de las 24 cubetas por hora).
  const totalTx = txByHour.reduce((s, h) => s + h.value, 0);
  const peakHour = txByHour.reduce((best, h, i) => h.value > txByHour[best]!.value ? i : best, 0);
  const sourceBreakdown = sourceRows.map((s) => ({ ...s, color: SOURCE_COLORS[s.key] ?? 'rgb(var(--fg) / 0.2)' }));

  // ── Render ──────────────────────────────────────────────────────────────────

  const cardStyle = {
    background: 'rgb(var(--surface-2))',
    borderRadius: 16,
    padding: '20px 22px',
    border: '1px solid rgb(var(--border) / 0.06)',
  } as const;

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '32px 24px 64px', fontFamily: 'inherit' }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-4xl">
            Analíticas
          </h1>
          {isEnterprise && (
            <span style={{ fontSize: 12, fontWeight: 600, background: 'rgb(var(--fg) / 0.12)', color: 'rgb(var(--fg))', border: '1px solid rgb(var(--fg) / 0.25)', borderRadius: 6, padding: '3px 8px' }}>
              Enterprise
            </span>
          )}
        </div>
        <p style={{ color: 'rgb(var(--muted))', fontSize: 14, fontWeight: 500, margin: 0 }}>
          {org.name} · últimos 30 días · hora en UTC
        </p>
      </div>

      {/* KPIs */}
      <div style={{ marginBottom: 28 }}>
        <SectionTitle>Resumen</SectionTitle>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          <KpiCard
            label="Total miembros"
            value={fmt(totalMembers)}
            sub={`${totalCustomers} clientes únicos`}
          />
          <KpiCard
            label="Nuevos este mes"
            value={fmt(newThisMonth)}
            sub={totalMembers > 0 ? `${pct(newThisMonth, totalMembers)} del total` : undefined}
            highlight={newThisMonth > 0}
          />
          <KpiCard
            label="Activos (30 días)"
            value={`${activityRate}%`}
            sub={`${fmt(activeMembers)} de ${fmt(totalMembers)} miembros`}
          />
          <KpiCard
            label="Check-ins este mes"
            value={fmt(checkinsThisMonth)}
            sub="escaneos de QR"
          />
          <KpiCard
            label="Puntos otorgados"
            value={fmt(pointsIssuedThisMonth)}
            sub="este mes"
          />
          <KpiCard
            label="Canjes completados"
            value={fmt(redemptionsThisMonth)}
            sub="este mes"
          />
        </div>
      </div>

      {/* Trends row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {/* New members per day */}
        <div style={cardStyle}>
          <SectionTitle>Nuevos miembros — últimos 30 días</SectionTitle>
          {totalMembers === 0 ? (
            <div style={{ height: 108, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgb(var(--muted))', fontSize: 12 }}>Sin datos aún</div>
          ) : (
            <BarChart data={membersByDay} color="#E8341A" height={90} sparse />
          )}
        </div>

        {/* Peak hours */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
            <SectionTitle>Actividad por hora (UTC)</SectionTitle>
            {totalTx > 0 && (
              <span style={{ fontSize: 11, color: '#E8341A', fontWeight: 700, background: 'rgba(232,52,26,0.1)', borderRadius: 6, padding: '3px 8px' }}>
                Pico: {peakHour}h
              </span>
            )}
          </div>
          {totalTx === 0 ? (
            <div style={{ height: 108, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgb(var(--muted))', fontSize: 12 }}>Sin datos aún</div>
          ) : (
            <BarChart data={txByHour} color="rgb(var(--fg) / 0.7)" height={90} showLabels />
          )}
        </div>
      </div>

      {/* Patterns row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 28 }}>
        {/* Day of week */}
        <div style={cardStyle}>
          <SectionTitle>Actividad por día de la semana</SectionTitle>
          {totalTx === 0 ? (
            <div style={{ height: 108, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgb(var(--muted))', fontSize: 12 }}>Sin datos aún</div>
          ) : (
            <BarChart data={txByDayOfWeek} color="rgb(var(--fg) / 0.7)" height={90} />
          )}
        </div>

        {/* Source breakdown */}
        <div style={cardStyle}>
          <SectionTitle>Fuentes de puntos — últimos 30 días</SectionTitle>
          {sourceBreakdown.length === 0 ? (
            <div style={{ height: 108, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgb(var(--muted))', fontSize: 12 }}>Sin datos aún</div>
          ) : (
            <div style={{ paddingTop: 8 }}>
              {sourceBreakdown.map((s) => (
                <SourceBar key={s.label} label={s.label} value={s.value} total={totalTx} color={s.color} />
              ))}
              <div style={{ fontSize: 11, color: 'rgb(var(--muted))', marginTop: 12 }}>{totalTx} transacciones en 30 días</div>
            </div>
          )}
        </div>
      </div>

      {/* Per-card breakdown */}
      {cardStats.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <SectionTitle>Por tarjeta de lealtad</SectionTitle>
          <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgb(var(--border) / 0.06)' }}>
                  {['Tarjeta', 'Miembros', 'Puntos activos', 'Check-ins este mes', 'Activos (30d)'].map((h) => (
                    <th key={h} style={{ padding: '12px 18px', fontSize: 12, fontWeight: 600, color: 'rgb(var(--muted))', textAlign: 'left' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cardStats.map((row, i) => (
                  <tr
                    key={row.name}
                    style={{ borderBottom: i < cardStats.length - 1 ? '1px solid rgb(var(--border) / 0.04)' : 'none' }}
                  >
                    <td style={{ padding: '14px 18px', fontSize: 13, fontWeight: 700, color: 'rgb(var(--fg))' }}>{row.name}</td>
                    <td style={{ padding: '14px 18px', fontSize: 13, color: 'rgb(var(--muted))' }}>{fmt(row.members)}</td>
                    <td style={{ padding: '14px 18px', fontSize: 13, color: 'rgb(var(--muted))' }}>{fmt(row.totalPoints)}</td>
                    <td style={{ padding: '14px 18px', fontSize: 13, color: row.checkinsMonth > 0 ? '#E8341A' : 'rgb(var(--muted))', fontWeight: row.checkinsMonth > 0 ? 700 : 400 }}>
                      {row.checkinsMonth}
                    </td>
                    <td style={{ padding: '14px 18px', fontSize: 13, color: 'rgb(var(--muted))' }}>
                      {row.members > 0 ? `${row.active} (${pct(row.active, row.members)})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cohort retention */}
      {cohorts.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <SectionTitle>Retención por cohorte</SectionTitle>
          <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgb(var(--border) / 0.06)' }}>
                  {['Cohorte', 'Nuevos', 'Mes 1', 'Mes 2', 'Mes 3'].map((h) => (
                    <th key={h} style={{ padding: '12px 18px', fontSize: 12, fontWeight: 600, color: 'rgb(var(--muted))', textAlign: h === 'Cohorte' ? 'left' : 'center' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cohorts.map((row, i) => {
                  const month = new Date(row.cohortMonth).toLocaleDateString('es-CO', { month: 'short', year: 'numeric' });
                  // Retención como escala de un solo tono: más retención, más coral.
                  const retBg = (pct: number) => `rgb(232 52 26 / ${pct > 0 ? 0.08 + (Math.min(pct, 100) / 100) * 0.32 : 0})`;
                  return (
                    <tr key={row.cohortMonth} style={{ borderBottom: i < cohorts.length - 1 ? '1px solid rgb(var(--border) / 0.04)' : 'none' }}>
                      <td style={{ padding: '12px 18px', fontWeight: 600, color: 'rgb(var(--fg))' }}>{month}</td>
                      <td style={{ padding: '12px 18px', textAlign: 'center', color: 'rgb(var(--muted))' }}>{row.newUsers}</td>
                      {([row.m1, row.m2, row.m3] as number[]).map((r, ri) => (
                        <td key={ri} style={{ padding: '12px 18px', textAlign: 'center' }}>
                          {row.newUsers > 0 ? (
                            <span style={{
                              display: 'inline-block', minWidth: 48,
                              background: retBg(r),
                              color: r > 0 ? 'rgb(var(--fg))' : 'rgb(var(--muted))',
                              borderRadius: 6, padding: '3px 8px',
                              fontWeight: 700, fontSize: 11,
                            }}>
                              {r > 0 ? `${r}%` : '—'}
                            </span>
                          ) : '—'}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Enterprise section */}
      <EnterpriseSection isEnterprise={isEnterprise} />
    </div>
  );
}
