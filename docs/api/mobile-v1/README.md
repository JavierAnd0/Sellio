# API móvil v1

Prefijo: `/api/mobile/v1`. Todas las rutas exigen `Authorization: Bearer <access token de Supabase>`.
Runtime Node. Los errores siempre tienen la forma:

```json
{ "error": { "code": "unauthorized", "message": "Tu sesión venció. Ingresa de nuevo." } }
```

`field` se agrega solo cuando el error es de un campo concreto. `message` viene en español, listo para mostrar.

Códigos: `unauthorized`, `forbidden`, `not_found`, `invalid_input`, `trial_expired`, `plan_limit`,
`plan_required`, `locked_option`, `managed_elsewhere`, `server_error`.

## GET /me

Perfil del usuario, su negocio, plan efectivo y estado de cobro.

- Body: ninguno.
- Respuesta 200: ver [fixtures/me.json](fixtures/me.json).
- `billing.managedIn`: `app_store` si el proveedor es Apple, `web` si es Wompi, siempre que la suscripción esté `active` y su `currentPeriodEnd` no haya pasado; si no `null` (por ejemplo `past_due` durante el periodo de gracia de Apple).
- Errores: 401 `unauthorized` (sin token o token inválido), 403 `forbidden` ("No encontramos tu negocio.").

## POST /billing/apple

Activa el plan comprado con StoreKit 2. Solo el dueño. La compra debe hacerse con
`appAccountToken` = id de la org (`org.id` de `/me`).

- Body: `{ "signedTransaction": "<JWS de Transaction.jsonRepresentation>" }`.
- Respuesta 200: el objeto `billing` de [fixtures/me.json](fixtures/me.json) (con `managedIn: "app_store"` si quedó activo).
- Errores: 403 `forbidden` ("Solo el dueño del negocio puede cambiar el plan." o "Esta compra no pertenece a tu negocio."),
  409 `managed_elsewhere` ("Tu plan ya se paga desde la web. Puedes seguir usándolo aquí."),
  422 `invalid_input` (la firma de Apple no valida o el producto no es de Sellio), 500 `server_error`.
- Apple también avisa cada renovación, vencimiento o reembolso a `POST /api/webhooks/apple` (App Store Server Notifications V2).
