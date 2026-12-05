'use client';

import { type CSSProperties, useMemo, useState, useTransition } from 'react';

import { Alert, Button } from '@sellio/ui';

import { createFirstCardAction } from '@/actions/onboarding/onboarding.actions';
import type { Palette } from './palettes';
import { WALLET_FONT, type Tier } from '@/components/cards/builder-catalog';
import { CardFromDesign } from '@/components/cards/card-renderer';
import { askToUpgrade } from '@/lib/plans';

interface Step2CardProps {
  palette: Palette;
  cardName: string;
  businessName: string;
  /** Plan efectivo de la organización: Elite durante la prueba. */
  tier: Tier;
  trialDaysLeft: number | null;
  onNext: (data: { cardName: string; palette: Palette; cardId: string }) => void;
  onBack: () => void;
  onPaletteChange?: (palette: Palette) => void;
  onCardNameChange?: (name: string) => void;
}

type TabId = 'templates' | 'background' | 'colors' | 'typography' | 'elements';
type TemplateId = 'classic' | 'bold' | 'split' | 'luxury' | 'stamp' | 'minimal';
type PointsStyleId = 'number' | 'bar' | 'stamps' | 'stars';

interface BuilderPalette {
  id: string;
  primary: string;
  bg: string;
  name: string;
}

interface BuilderState {
  template: TemplateId;
  palette: string;
  font: string;
  businessName: string;
  cardName: string;
  pattern: string;
  pointsStyle: PointsStyleId;
  showBadge: boolean;
  badgeText: string;
  showMemberNum: boolean;
  qrStyle: 'simple' | 'colored' | 'logo';
}

const TIER_ORDER: Record<Tier, number> = { free: 0, basic: 1, elite: 2, enterprise: 3 };
const canUse = (tier: Tier, required: Tier) => TIER_ORDER[tier] >= TIER_ORDER[required];

/** "Prueba Elite · 20 días" durante la prueba; si no, el nombre del plan. */
function planLabel(tier: Tier, trialDaysLeft: number | null): string {
  if (trialDaysLeft !== null && trialDaysLeft > 0) {
    return `Prueba Elite · ${trialDaysLeft} ${trialDaysLeft === 1 ? 'día' : 'días'}`;
  }
  const names: Record<Tier, string> = { free: 'Plan Gratis', basic: 'Plan Basic', elite: 'Plan Elite', enterprise: 'Plan Enterprise' };
  return names[tier];
}

const BASE_PALETTES: BuilderPalette[] = [
  {
    id: 'coral',
    primary: '#E8341A',
    bg: 'linear-gradient(135deg,#1A0806 0%,#3A1006 55%,#E8341A 100%)',
    name: 'Coral',
  },
  {
    id: 'indigo',
    primary: '#5B3FE8',
    bg: 'linear-gradient(135deg,#09061A 0%,#1A0D4A 55%,#5B3FE8 100%)',
    name: 'Indigo',
  },
  {
    id: 'emerald',
    primary: '#1A8C5B',
    bg: 'linear-gradient(135deg,#021208 0%,#083220 55%,#1A8C5B 100%)',
    name: 'Esmeralda',
  },
  {
    id: 'amber',
    primary: '#C17D3C',
    bg: 'linear-gradient(135deg,#100B04 0%,#2E1E08 55%,#C17D3C 100%)',
    name: 'Ambar',
  },
  {
    id: 'violet',
    primary: '#9B3FE8',
    bg: 'linear-gradient(135deg,#0A0618 0%,#22084A 55%,#9B3FE8 100%)',
    name: 'Violeta',
  },
  {
    id: 'teal',
    primary: '#1A8C8C',
    bg: 'linear-gradient(135deg,#021010 0%,#083030 55%,#1A8C8C 100%)',
    name: 'Teal',
  },
];

const PATTERNS = [
  { id: 'none', name: 'Sin patron', css: '', size: '' },
  {
    id: 'dots',
    name: 'Puntos',
    css: 'radial-gradient(circle, rgba(255,255,255,0.12) 1px, transparent 1px)',
    size: '20px 20px',
  },
  {
    id: 'lines',
    name: 'Lineas',
    css: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 14px)',
    size: '',
  },
  {
    id: 'grid',
    name: 'Grid',
    css: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
    size: '24px 24px',
  },
];

const TEMPLATES: Array<{ id: TemplateId; name: string; tier: Tier }> = [
  { id: 'classic', name: 'Classic', tier: 'free' },
  { id: 'bold', name: 'Bold', tier: 'basic' },
  { id: 'split', name: 'Split', tier: 'basic' },
  { id: 'luxury', name: 'Luxury', tier: 'elite' },
  { id: 'stamp', name: 'Stamp', tier: 'basic' },
  { id: 'minimal', name: 'Minimal', tier: 'basic' },
];

const BADGE_OPTIONS = ['Cliente VIP', 'Cliente frecuente', 'Miembro fundador', 'Miembro oro', 'Miembro plata', 'Miembro bronce'];
const POINTS_STYLES: Array<{ id: PointsStyleId; label: string; tier: Tier }> = [
  { id: 'number', label: 'Numero', tier: 'free' },
  { id: 'bar', label: 'Barra', tier: 'basic' },
  { id: 'stamps', label: 'Sellos', tier: 'basic' },
  { id: 'stars', label: 'Estrellas', tier: 'elite' },
];

const DEFAULT_BUILDER: BuilderState = {
  template: 'classic',
  palette: 'coral',
  font: 'syne',
  businessName: 'Cafe Central',
  cardName: 'Member Card',
  pattern: 'none',
  pointsStyle: 'number',
  showBadge: false,
  badgeText: 'Cliente VIP',
  showMemberNum: false,
  qrStyle: 'simple',
};

const tabs: Array<{ id: TabId; label: string }> = [
  { id: 'templates', label: 'Plantillas' },
  { id: 'background', label: 'Fondo' },
  { id: 'colors', label: 'Colores' },
  { id: 'elements', label: 'Elementos' },
];

export function Step2Card({
  palette,
  cardName,
  businessName,
  tier,
  trialDaysLeft,
  onNext,
  onBack,
  onPaletteChange,
  onCardNameChange,
}: Step2CardProps) {
  const [activeTab, setActiveTab] = useState<TabId>('templates');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [description, setDescription] = useState('');
  // Igual que en "Nueva tarjeta": se elige aquí y no se puede cambiar después.
  const [cardType, setCardType] = useState<'stamps' | 'points'>('stamps');
  const [pointsPerCheckin, setPointsPerCheckin] = useState(1);
  const [rewardDescription, setRewardDescription] = useState('Un café gratis');
  const [pointsForReward, setPointsForReward] = useState(10);
  const [maxMembers, setMaxMembers] = useState('');
  const [s, setS] = useState<BuilderState>({
    ...DEFAULT_BUILDER,
    cardName,
    businessName,
    palette:
      BASE_PALETTES.find((p) => p.primary.toLowerCase() === palette.primary.toLowerCase())?.id ?? 'coral',
  });

  const palettes = useMemo(() => BASE_PALETTES, []);
  const selectedPalette = (palettes.find((p) => p.id === s.palette) ?? palettes[0])!;

  const setBuilderState = <K extends keyof BuilderState>(key: K, value: BuilderState[K]) =>
    setS((prev) => ({ ...prev, [key]: value }));

  const handleUpgrade = (required: Tier) => {
    askToUpgrade(required === 'basic' ? 'basic' : 'elite');
  };

  // Mismo formato que guarda el builder: lo que se ve aquí es lo que queda guardado.
  const design = useMemo(
    () => ({
      cardType,
      businessName: s.businessName,
      cardName: s.cardName,
      template: s.template,
      palette: s.palette,
      font: s.font,
      pattern: s.pattern,
      pointsStyle: cardType === 'stamps' ? 'stamps' : s.pointsStyle,
      showBadge: s.showBadge,
      badgeText: s.badgeText,
      showMemberNum: s.showMemberNum,
      qrStyle: s.qrStyle,
      stampIcon: 'check',
      primaryColor: selectedPalette.primary,
      gradientBg: selectedPalette.bg,
    }),
    [cardType, s, selectedPalette],
  );

  const handleSubmit = () => {
    if (!s.cardName.trim()) {
      setError('El nombre de la tarjeta es obligatorio.');
      return;
    }
    if (!rewardDescription.trim()) {
      setError('Escribe el premio que gana el cliente.');
      return;
    }
    if (cardType === 'stamps' && (pointsForReward < 2 || pointsForReward > 20)) {
      setError('La tarjeta puede tener de 2 a 20 sellos.');
      return;
    }
    if (cardType === 'points' && (pointsPerCheckin < 1 || pointsForReward < 1)) {
      setError('Los puntos por visita y los puntos para el premio deben ser al menos 1.');
      return;
    }
    setError(null);

    startTransition(async () => {
      const result = await createFirstCardAction({
        cardName: s.cardName.trim(),
        businessName,
        description: description.trim() || null,
        rewardDescription: rewardDescription.trim(),
        pointsPerCheckin: cardType === 'stamps' ? 1 : pointsPerCheckin,
        pointsForReward,
        maxMembers: maxMembers.trim() === '' ? null : maxMembers.trim(),
        design,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSaved(true);
      setTimeout(() => setSaved(false), 1200);

      const nextPalette: Palette = {
        name: selectedPalette.name,
        primary: selectedPalette.primary,
        bg: selectedPalette.bg,
      };

      onPaletteChange?.(nextPalette);
      onCardNameChange?.(s.cardName.trim());
      onNext({ cardName: s.cardName.trim(), palette: nextPalette, cardId: result.cardId });
    });
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] overflow-hidden rounded-2xl border border-white/10 bg-[#0D0B09] text-[#F5F0EB] shadow-2xl">
      <style jsx>{`
        .font-display-custom {
          font-family: ${WALLET_FONT};
        }
        .font-body-custom {
          font-family: ${WALLET_FONT};
        }
      `}</style>

      <div className="flex h-12 items-center gap-4 border-b border-white/10 bg-[#111009] px-4">
        <div className="flex items-center gap-2">
          <div className="flex size-6 items-center justify-center rounded-md bg-[#E8341A] font-display text-xs font-extrabold text-white">
            S
          </div>
          <span className="font-display text-sm font-extrabold">Sellio.</span>
        </div>
        <div className="h-6 w-px bg-white/10" />
        <span className="text-[11px] text-white/50">Card Builder</span>
        <div className="h-6 w-px bg-white/10" />
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold">
          {planLabel(tier, trialDaysLeft)}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Button type="button" loading={isPending} size="sm" onClick={handleSubmit}>
            {saved ? 'Guardado' : 'Guardar cambios'}
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="grid min-h-[720px] min-w-[1024px] grid-cols-[260px_minmax(520px,1fr)_240px]">
        <div className="flex min-w-[260px] flex-col border-r border-white/10 bg-[#111009]">
          <div className="grid grid-cols-3 border-b border-white/10">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`border-b px-1 py-2 text-[9px] font-semibold uppercase tracking-[0.09em] ${
                  activeTab === tab.id ? 'border-[#E8341A] text-[#E8341A]' : 'border-transparent text-white/40 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === 'templates' && (
              <div>
                <p className="mb-3 text-[10px] uppercase tracking-[0.12em] text-white/45">Layout</p>
                <div className="grid grid-cols-2 gap-2">
                  {TEMPLATES.map((tpl) => {
                    const locked = !canUse(tier, tpl.tier);
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => (locked ? handleUpgrade(tpl.tier) : setBuilderState('template', tpl.id))}
                        className={`relative aspect-[1.55] overflow-hidden rounded-md border-2 ${
                          s.template === tpl.id ? 'border-[#E8341A]' : 'border-transparent'
                        } ${locked ? 'opacity-40' : ''}`}
                      >
                        <MiniTemplatePreview template={tpl.id} palette={selectedPalette} />
                        {locked ? (
                          <div className="absolute inset-0 grid place-items-center bg-black/50 text-sm">🔒</div>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'background' && (
              <>
                <p className="mb-3 text-[10px] uppercase tracking-[0.12em] text-white/45">Gradientes base</p>
                <div className="grid grid-cols-3 gap-2">
                  {palettes.map((paletteOption) => (
                    <button
                      key={paletteOption.id}
                      type="button"
                      className={`aspect-square rounded-md border-2 ${s.palette === paletteOption.id ? 'border-white' : 'border-transparent'}`}
                      style={{ background: paletteOption.bg }}
                      onClick={() => setBuilderState('palette', paletteOption.id)}
                    />
                  ))}
                </div>

                <p className="mb-2 mt-5 text-[10px] uppercase tracking-[0.12em] text-white/45">Patron overlay</p>
                <div className="space-y-1">
                  {PATTERNS.map((pattern) => {
                    const locked = pattern.id !== 'none' && !canUse(tier, 'elite');
                    return (
                      <button
                        key={pattern.id}
                        type="button"
                        onClick={() => (locked ? handleUpgrade('elite') : setBuilderState('pattern', pattern.id))}
                        className={`flex w-full items-center gap-2 rounded-md border px-2 py-2 text-left ${
                          s.pattern === pattern.id ? 'border-white/20 bg-white/10' : 'border-transparent'
                        } ${locked ? 'opacity-40' : ''}`}
                      >
                        <span
                          className="size-5 rounded-sm border border-white/15 bg-black/40"
                          style={{
                            backgroundImage: pattern.css || undefined,
                            backgroundSize: pattern.size || undefined,
                          }}
                        />
                        <span className="text-xs">{pattern.name}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeTab === 'colors' && (
              <>
                <p className="mb-3 text-[10px] uppercase tracking-[0.12em] text-white/45">Color primario</p>
                <div className="grid grid-cols-3 gap-2">
                  {palettes.map((paletteOption) => (
                    <button
                      key={paletteOption.id}
                      type="button"
                      className={`h-8 rounded-md border-2 ${s.palette === paletteOption.id ? 'border-white' : 'border-transparent'}`}
                      style={{ background: paletteOption.primary }}
                      onClick={() => setBuilderState('palette', paletteOption.id)}
                    />
                  ))}
                </div>
              </>
            )}

            {activeTab === 'elements' && (
              <>
                {cardType === 'points' ? (
                <>
                <p className="mb-3 text-[10px] uppercase tracking-[0.12em] text-white/45">Cómo se ven los puntos</p>
                <div className="space-y-1">
                  {POINTS_STYLES.map((style) => {
                    const locked = !canUse(tier, style.tier);
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => (locked ? handleUpgrade(style.tier) : setBuilderState('pointsStyle', style.id))}
                        className={`flex w-full items-center justify-between rounded-md border px-2 py-2 text-xs ${
                          s.pointsStyle === style.id ? 'border-white/20 bg-white/10' : 'border-transparent'
                        } ${locked ? 'opacity-45' : ''}`}
                      >
                        {style.label}
                        {locked ? '🔒' : s.pointsStyle === style.id ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>
                </>
                ) : null}

                <div className={`${cardType === 'points' ? 'mt-5 ' : ''}space-y-2 rounded-lg border border-white/10 bg-white/5 p-3`}>
                  <label className="flex items-center justify-between text-xs">
                    <span>Distintivo (igual para todos)</span>
                    <input
                      type="checkbox"
                      checked={s.showBadge}
                      onChange={() => setBuilderState('showBadge', !s.showBadge)}
                    />
                  </label>
                  {s.showBadge ? (
                    <select
                      className="w-full rounded-md border border-white/15 bg-black/25 p-2 text-xs"
                      value={s.badgeText}
                      onChange={(e) => setBuilderState('badgeText', e.target.value)}
                    >
                      {BADGE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : null}

                  <label className="flex items-center justify-between text-xs">
                    <span>Número de miembro</span>
                    <input
                      type="checkbox"
                      checked={s.showMemberNum}
                      onChange={() => setBuilderState('showMemberNum', !s.showMemberNum)}
                    />
                  </label>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="relative flex min-w-[520px] items-center justify-center overflow-hidden bg-[#0D0B09]">
          <div
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              backgroundImage: 'radial-gradient(rgba(46,42,38,1) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />
          <div className="relative z-10">
            <CardFromDesign design={design} primaryColor={selectedPalette.primary} W={420} H={254} />
          </div>
        </div>

        <div className="min-w-[240px] overflow-y-auto border-l border-white/10 bg-[#111009]">
          <div className="border-b border-white/10 p-4">
            <p className="mb-2 text-[10px] uppercase tracking-[0.12em] text-white/45">Tipo de tarjeta</p>
            <div className="mb-1 grid grid-cols-2 gap-1 rounded-lg bg-black/30 p-1" role="radiogroup" aria-label="Tipo de tarjeta">
              {([
                { id: 'stamps', label: 'Sellos' },
                { id: 'points', label: 'Puntos' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={cardType === opt.id}
                  onClick={() => {
                    setCardType(opt.id);
                    setPointsPerCheckin(opt.id === 'stamps' ? 1 : 10);
                    setPointsForReward(opt.id === 'stamps' ? 10 : 100);
                  }}
                  className={`rounded-md py-1.5 text-xs font-semibold ${
                    cardType === opt.id ? 'bg-[#E8341A] text-white' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="mb-4 text-[10px] leading-snug text-white/45">
              {cardType === 'stamps'
                ? 'Un sello por visita hasta completar la tarjeta. No se puede cambiar después.'
                : 'Suma puntos en cada visita y se canjean al llegar a la meta. No se puede cambiar después.'}
            </p>
            <p className="mb-3 text-[10px] uppercase tracking-[0.12em] text-white/45">Contenido</p>
            <ControlInput
              label="Nombre del negocio"
              value={s.businessName}
              onChange={(v) => setBuilderState('businessName', v)}
              maxLength={30}
              disabled
            />
            <ControlInput
              label="Nombre de la tarjeta"
              value={s.cardName}
              onChange={(v) => {
                setBuilderState('cardName', v);
                onCardNameChange?.(v);
              }}
              maxLength={60}
            />
            <ControlInput label="Descripción" value={description} onChange={setDescription} maxLength={200} />
            <ControlInput label="Premio" value={rewardDescription} onChange={setRewardDescription} maxLength={60} />
            {cardType === 'stamps' ? (
              <ControlInput
                label="Sellos para el premio (2 a 20)"
                value={String(pointsForReward)}
                onChange={(v) => setPointsForReward(Math.floor(Number(v)) || 0)}
                type="number"
              />
            ) : (
              <>
                <ControlInput
                  label="Puntos por visita"
                  value={String(pointsPerCheckin)}
                  onChange={(v) => setPointsPerCheckin(Math.floor(Number(v)) || 0)}
                  type="number"
                />
                <ControlInput
                  label="Puntos para el premio"
                  value={String(pointsForReward)}
                  onChange={(v) => setPointsForReward(Math.floor(Number(v)) || 0)}
                  type="number"
                />
              </>
            )}
            <ControlInput
              label="Máximo de miembros"
              value={maxMembers}
              onChange={setMaxMembers}
              type="number"
              placeholder="Sin límite"
            />
          </div>

          <div className="p-4">
            <button
              type="button"
              onClick={onBack}
              className="w-full rounded-md border border-white/15 px-3 py-2 text-xs text-white/80 hover:bg-white/10"
            >
              Volver al paso anterior
            </button>
          </div>
        </div>
        </div>
      </div>

      {error ? (
        <div className="border-t border-white/10 px-4 py-3">
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}
    </div>
  );
}

function ControlInput({
  label,
  value,
  onChange,
  error,
  maxLength,
  type = 'text',
  placeholder,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  maxLength?: number;
  type?: 'text' | 'number';
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label className="mb-3 block">
      <p className="mb-1 text-[11px] text-white/55">{label}</p>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        type={type}
        min={type === 'number' ? 1 : undefined}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full rounded-md border border-white/15 bg-[#201D18] px-3 py-2 text-xs outline-none focus:border-[#E8341A] disabled:cursor-not-allowed disabled:opacity-60"
      />
      {error ? <p className="mt-1 text-[10px] text-red-300">{error}</p> : null}
    </label>
  );
}

function MiniTemplatePreview({ template, palette }: { template: TemplateId; palette: BuilderPalette }) {
  const common: CSSProperties = { width: '100%', height: '100%' };
  if (template === 'split') {
    return (
      <div style={common} className="flex">
        <div className="w-[45%]" style={{ background: palette.primary }} />
        <div className="flex-1 bg-black/80" />
      </div>
    );
  }
  if (template === 'minimal') return <div style={common} className="bg-[#F5F0EB]" />;
  if (template === 'bold') return <div style={{ ...common, background: palette.primary }} />;
  if (template === 'luxury')
    return <div style={{ ...common, background: 'linear-gradient(135deg,#0A0806,#1A1208)' }} />;
  if (template === 'stamp') return <div style={{ ...common, background: palette.bg }} />;
  return <div style={{ ...common, background: palette.bg }} />;
}
