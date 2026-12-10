-- ============================================================================
-- Sellio — Premios por nivel
-- ============================================================================
-- Una tarjeta de puntos puede tener más de un premio: el base (points_for_reward
-- y reward_description, que no cambian) y otros más caros en reward_tiers, por
-- ejemplo 150 puntos para un desayuno. El cliente decide si canjea el primero o
-- sigue juntando. Cada elemento es {"points": entero > 0, "description": texto}.
-- ============================================================================

alter table public.cards
  add column if not exists reward_tiers jsonb not null default '[]'::jsonb;

alter table public.cards
  drop constraint if exists cards_reward_tiers_is_array;
alter table public.cards
  add constraint cards_reward_tiers_is_array
  check (jsonb_typeof(reward_tiers) = 'array' and jsonb_array_length(reward_tiers) <= 5);
