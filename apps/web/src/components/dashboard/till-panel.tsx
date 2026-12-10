'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';

import type { RewardTier } from '@sellio/domain';

import { CustomerTable } from '@/components/cards/customer-table';
import { ReloadButton } from '@/components/dashboard/reload-button';

type Customers = ComponentProps<typeof CustomerTable>['customers'];

export interface TillCard {
  id: string;
  name: string;
  pointsPerCheckin: number;
  pointsForReward: number;
  rewardDescription: string;
  rewardTiers: RewardTier[];
  cardType: 'stamps' | 'points';
  /** `null` si no se pudieron cargar. */
  customers: Customers | null;
}

const CARD_KEY = 'sellio_till_card';

/** Evento para llenar la caja desde otra parte del inicio (p. ej. un movimiento). */
export const TILL_SEARCH_EVENT = 'sellio-till-search';
export interface TillSearchDetail {
  cardId: string;
  q: string;
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

/**
 * Caja del inicio: se busca, se suma y se canjea aquí mismo, con las mismas
 * filas y acciones de Clientes. Con varias tarjetas, primero se elige cuál.
 */
export function TillPanel({ cards, timeZone }: { cards: TillCard[]; timeZone?: string | null }) {
  const [cardId, setCardId] = useState(cards[0]?.id ?? '');
  const [searchRequest, setSearchRequest] = useState<{ q: string; n: number } | null>(null);
  const card = cards.find((c) => c.id === cardId) ?? cards[0];
  /** Aviso para lectores de pantalla al cambiar de tarjeta (la tabla se monta de nuevo y su región viva también). */
  const [announce, setAnnounce] = useState('');
  /** Se vacía antes de decirlo: así se repite aunque el texto sea el mismo de antes. */
  const say = (text: string) => {
    setAnnounce('');
    requestAnimationFrame(() => setAnnounce(text));
  };
  const nameOf = (id: string) => cards.find((c) => c.id === id)?.name ?? '';

  // La tarjeta elegida se recuerda en este dispositivo.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(CARD_KEY);
    } catch {
      /* almacenamiento bloqueado: se usa la primera tarjeta */
    }
    if (saved && cards.some((c) => c.id === saved)) {
      setCardId(saved);
      setHomeId(saved);
    }
  }, [cards]);
  /** Tarjeta elegida a propósito; las búsquedas puntuales en otra vuelven aquí. */
  const [homeId, setHomeId] = useState(cards[0]?.id ?? '');
  const chooseCard = (id: string) => {
    setCardId(id);
    setHomeId(id);
    setSearchRequest(null);
    try {
      localStorage.setItem(CARD_KEY, id);
    } catch {
      /* no se recuerda, pero la caja sigue */
    }
  };
  /** Vuelve a la tarjeta de siempre sin repetir la búsqueda que trajo a esta. */
  const goHome = () => {
    if (cardId !== homeId) say(`De vuelta en ${nameOf(homeId)}.`);
    setCardId(homeId);
    setSearchRequest(null);
    // Solo si de verdad cambia de tarjeta (la caja se monta de nuevo).
    focusSearch.current = cardId !== homeId;
  };
  // Al volver, la caja se monta de nuevo: el foco sigue en el buscador, listo para el siguiente.
  const focusSearch = useRef(false);
  useEffect(() => {
    if (!focusSearch.current) return;
    focusSearch.current = false;
    document.getElementById('customer-search')?.focus();
  }, [cardId]);

  useEffect(() => {
    const onSearch = (e: Event) => {
      const { cardId: id, q } = (e as CustomEvent<TillSearchDetail>).detail;
      // Puntual: no cambia la tarjeta predeterminada.
      const target = cards.find((c) => c.id === id);
      if (target) {
        setCardId(id);
        // Que el lector de pantalla sepa en qué tarjeta quedó la caja.
        setAnnounce('');
        requestAnimationFrame(() => setAnnounce(`Buscando en ${target.name}: ${q}.`));
      }
      focusSearch.current = false;
      setSearchRequest({ q, n: Date.now() });
    };
    window.addEventListener(TILL_SEARCH_EVENT, onSearch);
    return () => window.removeEventListener(TILL_SEARCH_EVENT, onSearch);
  }, [cards]);

  if (!card) return null;

  return (
    <div className="flex flex-col gap-4">
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      {cards.length > 1 && (
        <div className="flex flex-col gap-1.5 sm:max-w-xs">
          <label htmlFor="till-card" className="text-sm font-semibold text-fg">
            Tarjeta
          </label>
          <select
            id="till-card"
            value={card.id}
            onChange={(e) => chooseCard(e.target.value)}
            className={`h-12 w-full rounded-[10px] border border-border/15 bg-surface-2 px-4 text-base text-fg md:h-11 md:text-sm ${focusRing}`}
          >
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {card.id !== homeId && (
            // Cambio puntual (un cliente de otra tarjeta): se dice y se puede volver.
            <p className="flex flex-wrap items-center gap-x-1 text-xs text-muted">
              Solo para este cliente ·
              <button
                type="button"
                onClick={goHome}
                className={`inline-flex min-h-11 items-center rounded-lg px-1 font-semibold text-fg underline decoration-border/30 underline-offset-4 hover:decoration-fg md:min-h-8 ${focusRing}`}
              >
                Volver a {cards.find((c) => c.id === homeId)?.name}
              </button>
            </p>
          )}
        </div>
      )}

      {card.customers === null ? (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          No pudimos cargar los clientes.
          <ReloadButton />
        </p>
      ) : (
        <CustomerTable
          // Cambiar de tarjeta reinicia búsqueda y estado de las filas.
          key={card.id}
          variant="till"
          searchRequest={searchRequest}
          timeZone={timeZone}
          cardName={card.name}
          otherCards={cards.flatMap((c) => (c.id !== card.id && c.customers ? [{ id: c.id, name: c.name, customers: c.customers }] : []))}
          posterHref={`/app/cards/${card.id}/qr-poster`}
          // Al terminar con el cliente de otra tarjeta, la caja vuelve a la de siempre.
          onSearchCleared={goHome}
          onSearchOtherCard={(id, q) => {
            // Búsqueda puntual: cambia de tarjeta sin volverla la predeterminada.
            setCardId(id);
            say(`Buscando en ${nameOf(id)}: ${q}.`);
            focusSearch.current = false;
            setSearchRequest({ q, n: Date.now() });
          }}
          moreHref={`/app/cards/${card.id}/customers`}
          customers={card.customers}
          pointsPerCheckin={card.pointsPerCheckin}
          pointsForReward={card.pointsForReward}
          rewardDescription={card.rewardDescription}
          rewardTiers={card.rewardTiers}
          cardType={card.cardType}
        />
      )}
    </div>
  );
}
