-- ============================================================================
-- Sellio — Cobro por App Store: nuevo proveedor de pago 'apple'
-- ============================================================================
-- Va sola en su archivo: Postgres no deja usar un valor de enum recién agregado
-- dentro de la misma transacción en que se agrega.
alter type payment_provider add value if not exists 'apple';
