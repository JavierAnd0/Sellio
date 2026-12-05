# API móvil v1

Prefijo: `/api/mobile/v1`. Todas las rutas exigen `Authorization: Bearer <access token de Supabase>`.
Runtime Node. Los errores siempre tienen la forma:

```json
{ "error": { "code": "unauthorized", "message": "Tu sesión venció. Ingresa de nuevo." } }
```

`field` se agrega solo cuando el error es de un campo concreto. `message` viene en español, listo para mostrar.

Códigos: `unauthorized`, `forbidden`, `not_found`, `invalid_input`, `trial_expired`, `plan_limit`,
`plan_required`, `locked_option`, `managed_elsewhere`, `server_error`.

`trial_expired` ya no se emite: la prueba vencida no bloquea nada (el negocio sigue en el plan Gratis).
Se conserva en la lista para que las versiones de la app que lo manejan sigan compilando.

## GET /me

Perfil del usuario, su negocio, plan efectivo, límites y uso, y estado de cobro.

- Body: ninguno.
- Respuesta 200: ver [fixtures/me.json](fixtures/me.json).
- `org.logoUrl`: URL del logo del negocio o `null`. Es el mismo logo que lleva el pase de Apple Wallet (solo si está en el Storage del proyecto). Servidores anteriores no lo mandan: trátalo como opcional.
- `tier`: nivel de funciones (diseños, estadísticas avanzadas, campañas). Durante la prueba vigente (plan `free` con `trialDaysLeft > 0`) es `elite`; al terminar, `free`.
- `trialExpired`: la prueba terminó y el plan es `free`. Solo cambia textos; no bloquea la app ni la API.
- `limits`: `{ cards, customers }` del plan (`null` = sin límite). Se rigen por el plan, no por el tier: la prueba tiene los límites de Gratis (1 tarjeta, 50 clientes). Fuente: `packages/domain/src/plans/plans.ts`.
- `usage`: `{ cards, customers }`, conteos exactos de tarjetas y clientes registrados del negocio. Los clientes nuevos se cortan en el tope más un margen (Gratis 60, Basic 550); los inscritos nunca se bloquean. Servidores anteriores no mandan `limits` ni `usage`: trátalos como opcionales.
- `billing.managedIn`: `web` si Wompi está `active` y su `currentPeriodEnd` no ha pasado; `app_store` si Apple está `active` o `past_due` (Apple sigue intentando cobrar) y su `currentPeriodEnd` pasó hace menos de 60 días; si no `null`.
- `billing.cancelAtPeriodEnd`: `true` si la renovación automática está apagada (en Apple, `DID_CHANGE_RENEWAL_STATUS` / `AUTO_RENEW_DISABLED`): el plan sigue activo hasta `currentPeriodEnd` y no se renueva.
- Errores: 401 `unauthorized` (sin token o token inválido), 403 `forbidden` ("No encontramos tu negocio.").

## GET /analytics

- Respuesta 200: ver [fixtures/analytics.json](fixtures/analytics.json).
- `cohorts[].cohortMonth` es el mes de la cohorte como `"YYYY-MM"` (sin día). `m1`, `m2` y `m3` son el porcentaje de retención con un decimal (por ejemplo `76.9`), no enteros.

## POST /billing/apple

Activa el plan comprado con StoreKit 2. Solo el dueño. La compra debe hacerse con
`appAccountToken` = id de la org (`org.id` de `/me`).

- Body: `{ "signedTransaction": "<JWS de Transaction.jsonRepresentation>" }`.
- Respuesta 200: el objeto `billing` de [fixtures/me.json](fixtures/me.json) (con `managedIn: "app_store"` si quedó activo). Una compra vencida o reembolsada de un negocio que no pagaba por App Store no cambia nada: se responde el estado actual.
- Errores: 403 `forbidden` ("Solo el dueño del negocio puede cambiar el plan." o "Esta compra no pertenece a tu negocio."),
  409 `managed_elsewhere` ("Tu plan ya se paga desde la web. Puedes seguir usándolo aquí." o
  "Tu negocio ya tiene una suscripción activa con otra cuenta de Apple."),
  422 `invalid_input` (la firma de Apple no valida, el producto no es de Sellio, o es una compra de Sandbox en producción con `APPLE_IAP_ALLOW_SANDBOX_IN_PROD=false`), 500 `server_error`.
- Apple también avisa cada renovación, vencimiento o reembolso a `POST /api/webhooks/apple` (App Store Server Notifications V2).
