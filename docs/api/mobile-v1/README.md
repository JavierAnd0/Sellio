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

## Tarjetas

Una tarjeta (`Card`) tiene la forma de [fixtures/card.json](fixtures/card.json); la lista, la de
[fixtures/cards.json](fixtures/cards.json).

- `design`: JSON libre del builder (las mismas claves que guarda la web). La app debe conservar las que no edita.
- `activeMembers`, `totalPoints`, `totalScans`: clientes con la tarjeta, suma de sus puntos (o sellos) y movimientos
  registrados. Es la misma definición que la lista de tarjetas de la web. `totalPoints` y `totalScans` son nuevos:
  servidores anteriores no los mandan (opcionales en la app).
- `active`: `false` cuando la tarjeta se "eliminó" pero ya tenía clientes (se desactiva para conservar el historial).
- `publicUrl`: link de check-in del negocio (`buildCheckInUrl`): el del QR y el que se comparte.

Cuerpo de `POST /cards` y `PATCH /cards/{id}`:

```json
{
  "name": "Tarjeta de cafés",
  "description": null,
  "pointsPerCheckin": 1,
  "pointsForReward": 10,
  "rewardDescription": "Un café gratis",
  "maxMembers": null,
  "design": { "cardType": "stamps", "template": "classic", "stampIcon": "coffee" }
}
```

Validación (`cardInputSchema`): `name` 1–60, `description` ≤ 200, `pointsPerCheckin` y `pointsForReward` enteros ≥ 1,
`rewardDescription` no vacío, `maxMembers` entero > 0 o `null` (sin límite). La web limita además nombre de la tarjeta
a 25, nombre del negocio a 30, sellos 2–20 (y 1 por visita) y puntos 1–9999; la app usa los mismos límites.

Plan del diseño (`locked_option`, 403, `field: "design"`): la regla es la misma en la web y en la app. Se usa el tier
efectivo (`/me.tier`: Elite en la prueba, el del plan después) y solo se revisan las claves con plan que **cambian**
respecto a lo guardado: `template`, `pointsStyle`, `stampShape`, `stampIcon` y `pattern`. Una clave que falta en lo
guardado vale su valor por defecto (`/catalog.defaults`; el estilo de puntos por defecto es `stamps` en tarjetas de
sellos y `number` en las de puntos). Lo que la tarjeta ya tiene sigue permitido aunque sea de un plan más alto.

### GET /cards

- Respuesta 200: `{ "cards": [Card] }`.

### POST /cards

- Respuesta 201: la `Card` creada. El servidor agrega `design.primaryColor` con el color del negocio.
- Tarjetas de sellos (`design.cardType: "stamps"` o sin `cardType`): `pointsForReward` de 2 a 20 (si no, 422 con
  `field: "pointsForReward"`), y `pointsPerCheckin` se guarda siempre en 1.
- Errores: 402 `plan_limit` (límite de tarjetas del plan; ver `/me.limits.cards`), 403 `forbidden` (cajero),
  403 `locked_option`, 422 `invalid_input` con `field`.

### GET /cards/{id}

- Respuesta 200: la `Card`. 404 `not_found` si no es del negocio.

### PATCH /cards/{id}

- El `design` se **fusiona** con lo guardado (merge superficial): las claves que no vienen se conservan y las que vienen
  en `null` se borran (así se quita un color propio: `customPrimary`, `customGradient`, `customGradDark`).
- El tipo no se puede cambiar: un `design.cardType` distinto al guardado responde 422 `invalid_input` con
  `field: "cardType"`.
- Cambiar `pointsForReward` con clientes activos responde 422 con `field: "pointsForReward"`. En sellos, una meta nueva
  fuera de 2..20 también responde 422; `pointsPerCheckin` se guarda en 1.
- Errores: 403 `forbidden` (cajero), 403 `locked_option`, 404 `not_found`, 422 `invalid_input`.

### DELETE /cards/{id}

Igual que "Eliminar tarjeta" en la web. Solo owner o admin.

- Si la tarjeta ya tuvo clientes se desactiva (`active: false`) para conservar el historial; si no, se borra.
- Respuesta 200 `{ "result": "deleted" | "deactivated" }`. Con `deactivated` la tarjeta sigue en `GET /cards` como inactiva y cuenta para el límite de tarjetas del plan.
- Errores: 403 `forbidden` (cajero), 404 `not_found` (no existe, es de otro negocio o el id no es un UUID).

### POST /cards/stamp-image

Sello propio (plan Elite). `multipart/form-data` con el campo `image`.

- PNG, JPEG o WebP (se decide por los primeros bytes, no por el nombre ni el `Content-Type`), máximo 1 MB.
- Se guarda en el bucket público `card-assets`, en la carpeta del negocio.
- Respuesta 201: `{ "url": "..." }` ([fixtures/stamp-image.json](fixtures/stamp-image.json)). La app guarda
  `design.stampIcon = "custom"` y `design.customStampUrl = url`. El pase de Wallet usa esa imagen con las mismas reglas
  que el logo (solo del Storage del proyecto).
- Errores: 403 `locked_option` ("«Imagen propia» es del plan Elite."), 403 `forbidden` (cajero), 422 `invalid_input`
  con `field: "image"` (sin archivo, más de 1 MB o formato no permitido).

## GET /catalog

Todas las opciones del builder, las mismas que usa la web ([fixtures/catalog.json](fixtures/catalog.json); un test
exige que coincida con la respuesta).

- `templates`, `pointsStyles`, `stampShapes`, `patterns`: `{ id, name|label, tier }`. `tier` es el plan mínimo.
- `stampIcons`: `{ id, label, tier, category, keywords, nodes }`. `nodes` son los trazos de lucide del ícono:
  `[[tag, attrs]]` con `tag` en `path`, `circle`, `rect`, `line`, `polyline`, `polygon`, `ellipse`, en un lienzo de
  24×24 con trazo 2, sin relleno, puntas y uniones redondeadas. `custom` (imagen propia) no trae trazos.
- `gradientStyles`, `specialEffects`, `qrStyles`, `customLayouts`: `{ id, label }`.
- `gradientCombos`: `{ id, name, start, end }`. Elegir una guarda `customGradDark = start`,
  `customPrimary = end` y `customGradient = { id: "custom", primary: end, bg, name: "Custom" }` (en mayúsculas).
- `badgeOptions` (textos del distintivo) y `badgeMaxLength` (24, lo que muestra Wallet).
- `customElements`: `{ key, label }`, las claves booleanas de la plantilla Personalizada.
- `freeElements`: `{ front, back }` del modo libre, con `{ id, label, stampsLabel?, minSize, maxSize, colorEditable }`
  (`minSize: null` = sin control de tamaño). El reverso libre solo existe en tarjetas de sellos.
- `businessPresets`: plantillas por rubro `{ id, name, description, icon, cardType, tier, design }`; `tier` es el plan
  de su opción más alta.
- `defaults`: el valor que se pinta cuando el diseño no trae una clave.
- `palettes`: paletas base (las plantillas por rubro las usan).
- `fonts`: **obsoleto** (todo usa la letra del sistema desde que la tarjeta se ve como en Wallet). Se sigue mandando
  para versiones viejas de la app; no se debe usar.

## Páginas embebidas (`/embed/*`)

No están bajo `/api/mobile/v1`; las carga un `WKWebView` de la app.

### /embed/card-preview

Vista previa de la tarjeta, sin datos ni sesión. Protocolo con la app (handler `sellioPreview`):

1. La página envía `mounted` cuando ya puede recibir el diseño.
2. La app llama `window.sellioSetPreview(payload)` con
   `{ design, primaryColor, side: "front"|"back", view?: "card"|"wallet", pointsForReward?, rewardDescription?, orgName?, logoUrl?, renderId? }`.
   `view: "wallet"` muestra el pase tal como queda en Apple Wallet (siempre el frente).
3. La página envía `ready` cuando pintó el primer diseño. Si el payload trae `renderId`, después de pintar ese
   payload envía también `rendered:<renderId>` (la app lo usa para tomar miniaturas con `takeSnapshot`).

`?view=wallet` abre directo en el pase.

### /embed/qr-poster/{cardId}

El póster QR imprimible, el mismo del panel. Se pide con `Authorization: Bearer <access token de Supabase>` en el pedido
del documento (la página no hace otros pedidos con sesión: el QR va como data: URL y el logo es público).

- 200: HTML del póster (respeta `design.qrStyle`, el logo y "Hecho con Sellio" del plan Gratis).
- 401 sin token o token inválido, 403 cajero o usuario sin negocio, 404 si la tarjeta no es del negocio.
