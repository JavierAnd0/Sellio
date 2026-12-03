-- ============================================================================
-- Sellio — Última transacción cobrada de una suscripción
-- ============================================================================
-- App Store: guarda el transactionId más reciente aplicado, para que el
-- reembolso de una transacción vieja no le quite el plan a quien ya renovó.
alter table public.subscriptions
  add column if not exists provider_latest_transaction_id text;
