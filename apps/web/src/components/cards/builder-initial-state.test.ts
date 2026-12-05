import { describe, expect, it } from 'vitest';

import { builderStateFromSaved, canSimulateTier, designPayloadFrom } from './builder-initial-state';
import { DEFAULT_BUILDER } from './card-renderer';

// Claves que edita la app de iOS (BuilderDraft.fullDesign). El autosave web manda el
// diseño completo sin fusionar, así que cada una tiene que volver tal como se guardó.
const appDesign = {
  cardType: 'points',
  template: 'bold',
  palette: 'teal',
  gradientStyle: 'radial',
  font: 'playfair',
  businessName: 'Café Aurora',
  cardName: 'Club Aurora',
  pointsStyle: 'stars',
  stampIcon: 'coffee',
  stampShape: 'circle',
  showBadge: true,
  badgeText: 'VIP',
  showMemberNum: true,
  specialEffect: 'foil',
} as const;

describe('builderStateFromSaved', () => {
  it('restores every key the app can edit', () => {
    const state = builderStateFromSaved(appDesign, 'Nombre de la tarjeta');
    for (const [key, value] of Object.entries(appDesign)) {
      expect(state[key as keyof typeof state], key).toEqual(value);
    }
  });

  it('keeps the saved business name instead of the default', () => {
    expect(builderStateFromSaved({ businessName: 'Panadería Sol' }).businessName).toBe('Panadería Sol');
  });

  it('falls back to the defaults (and the card name) without a saved design', () => {
    const state = builderStateFromSaved(null, 'Mi tarjeta');
    expect(state.businessName).toBe(DEFAULT_BUILDER.businessName);
    expect(state.cardName).toBe('Mi tarjeta');
    expect(state.template).toBe(DEFAULT_BUILDER.template);
    expect(builderStateFromSaved(undefined).cardName).toBe(DEFAULT_BUILDER.cardName);
  });
});

describe('designPayloadFrom', () => {
  it('keeps the merchant primaryColor in what the web saves', () => {
    const payload = designPayloadFrom(builderStateFromSaved({ primaryColor: '#123456' }), '#123456');
    expect(payload.primaryColor).toBe('#123456');
  });

  it('saves every key the app edits', () => {
    const payload = designPayloadFrom(builderStateFromSaved(appDesign), '#E8341A');
    for (const [key, value] of Object.entries(appDesign)) {
      expect(payload[key as keyof typeof payload], key).toEqual(value);
    }
  });
});

describe('canSimulateTier', () => {
  it('only shows "Simular tier" in development', () => {
    expect(canSimulateTier('development')).toBe(true);
    expect(canSimulateTier('production')).toBe(false);
    expect(canSimulateTier('test')).toBe(false);
    expect(canSimulateTier(undefined)).toBe(false);
  });
});
