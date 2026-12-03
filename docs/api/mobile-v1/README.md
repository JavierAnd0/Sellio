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
- `billing.managedIn`: `app_store` si el proveedor es Apple y está activo, `web` si es Wompi y está activo, si no `null`.
- Errores: 401 `unauthorized` (sin token o token inválido), 403 `forbidden` ("No encontramos tu negocio.").
