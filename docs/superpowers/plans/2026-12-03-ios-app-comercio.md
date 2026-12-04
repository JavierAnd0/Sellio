# App iOS para el comercio (SwiftUI) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una app nativa de iPhone para que el dueño de un comercio se registre o inicie sesión, cree y edite sus tarjetas, vea sus estadísticas y pague su plan (Basic/Elite) desde el celular.

**Architecture:** La app SwiftUI (`apps/ios`) usa Supabase Auth (`supabase-swift`) para la sesión y habla con una API JSON nueva y versionada en `apps/web` (`/api/mobile/v1/*`, `Authorization: Bearer <access token de Supabase>`). Las reglas de negocio (límites de plan, prueba gratuita, creación de org) se extraen de los Server Actions a servicios que usan tanto las acciones web como la API, para que no haya dos copias. El cobro dentro de la app va por StoreKit 2 (lo exige Apple, guideline 3.1.1); el servidor verifica cada transacción firmada y activa el mismo `organizations.plan` que hoy activa Wompi. La vista previa de la tarjeta se pinta con el `CardFromDesign` real de la web dentro de un `WKWebView`, así la tarjeta en el iPhone es idéntica a la que ve el cliente.

**Tech Stack:** Swift 6 toolchain (modo de lenguaje Swift 5), SwiftUI, iOS 18.0+, Swift Charts, StoreKit 2, `supabase-swift` 2.x, Swift Testing, XcodeGen. Web: Next.js 16 Route Handlers (runtime Node), Supabase, `@apple/app-store-server-library`, Vitest.

**Spec:** No hay spec escrito. Fuente: el pedido de Javier en esta sesión (2026-12-03) más las decisiones tomadas en ella: app nativa solo iPhone en Swift; incluye registro/login, crear tarjeta, estadísticas y pagar el plan dentro de la app. Contexto de producto en `PRODUCT.md` y visual en `DESIGN.md`. La Task 1 deja la decisión registrada como ADR 0003.

## Global Constraints

- Plataforma: iPhone, **iOS 18.0** mínimo. Bundle id `co.sellio.app`. Sin iPad, sin Android.
- Copy en español de Colombia, de tú, sin jerga técnica (PRODUCT.md "Voz"). Fechas y números con `Locale(identifier: "es_CO")`. Código y nombres en inglés (CONTRIBUTING.md).
- Identidad visual intocable (DESIGN.md): fondo `#0A0A0A`, superficie `#131110`, superficie elevada `#1C1814`, coral `#E8341A`, texto `#F5F0EB`, muted `#88827D`, error `#FF4444`, éxito `#52D699`. Display **Syne 800**, cuerpo **Space Grotesk**. Radios: 10 inputs, 14 md, 20 tarjetas, 28 sheets. Sin resplandor coral. Modo oscuro siempre (`.preferredColorScheme(.dark)`).
- Accesibilidad: áreas táctiles ≥ 44 pt, contraste AA 4.5:1, Dynamic Type en el cuerpo.
- API: prefijo `/api/mobile/v1`. Errores siempre `{ "error": { "code": string, "message": string } }` con `message` en español listo para mostrar. Runtime Node (nunca `export const runtime = 'edge'`).
- Contraseña: mínimo 8 caracteres, al menos una mayúscula y un número (mismas reglas y mensajes que `register.action.ts`).
- Productos StoreKit (grupo "Planes Sellio"): `co.sellio.app.basic.monthly` → `basic`, `co.sellio.app.elite.monthly` → `elite` (Elite en nivel superior del grupo). El precio que se muestra sale siempre de `Product.displayPrice`, nunca escrito a mano. Enterprise no se vende en la app.
- Dentro de la app no hay botones, links ni textos que lleven a pagar fuera de Apple (Wompi o la web). Sí se permite decir que un plan ya se paga desde la web.
- Límites de tarjetas (los que impone hoy el servidor en `createCardAction`): `free` 1, `basic` 3, `elite`/`enterprise` sin límite. Analíticas avanzadas: solo `elite` y `enterprise`.
- Números honestos: si una cifra no se pudo calcular se muestra "—", nunca 0.
- Fuera de alcance: la caja (sumar/canjear) en la app, campañas, equipo, Sign in with Apple, iPad, Android, modo libre del builder.

## Review Focus

1. **Editar en el iPhone una tarjeta hecha en la web con modo libre, fuente propia o sello propio** → todo lo que la app no edita (`freeElems`, `freeElemsBack`, `customFontUrl`, `customStampUrl`, `customLayout`…) sigue igual después de guardar. Test: `card-service.test.ts › keeps web-only design keys on mobile update` (Task 3).
2. **Pagar dos veces**: un comercio con suscripción Wompi activa intenta comprar por Apple, o uno con Apple activo intenta pagar por Wompi → se rechaza con un mensaje claro y el plan no cambia. Tests: `apple route › rejects when a Wompi subscription is active` y `billing.actions › refuses checkout while App Store manages the plan` (Task 6); `PlanViewModel › hides purchase when managed on web` (Task 12).
3. **Una transacción de Apple que no es de esta org** (sin `appAccountToken` o con el de otra org), o una notificación repetida → 403 sin tocar el plan; la notificación repetida no se procesa dos veces. Tests: `apple route › rejects a transaction for another org`, `apple webhook › ignores an already processed notification` (Task 6).
4. **La sesión vence mientras se usa la app** → el cliente pide el token a `supabase-swift` (que lo refresca) en cada request; si aun así la API responde 401, la sesión se cierra y se vuelve al login con el aviso "Tu sesión venció. Ingresa de nuevo." Test: `APIClientTests › signs out on 401` (Task 8).
5. **Prueba vencida en plan free / cajero que inicia sesión** → la prueba vencida lleva a la pestaña Plan y crear tarjeta responde 402 `trial_expired` con el mismo texto de la web; un cajero ve un aviso de que la app es para dueños y administradores y que la caja sigue en la web. Tests: `cards route › returns 402 when the trial expired` (Task 3), `RootRouterTests › routes cashier to notice` (Task 9).

---

## File Structure

**Web (`apps/web/src`)**
- `lib/mobile/http.ts` — `mobileJson`, `mobileError`, tipo `MobileErrorCode`.
- `lib/mobile/context.ts` — `getMobileContext(request)`: valida el bearer y resuelve usuario + org + rol.
- `lib/mobile/me.ts` — `buildMeResponse(ctx)`, tipos `MeResponse` y `BillingSummary`.
- `lib/auth/register-account.ts` — el núcleo de `registerAction`, sin `redirect`.
- `lib/cards/card-service.ts` — `cardInputSchema`, `createCardForUser`, `updateCardForUser`, `mergeDesign`.
- `lib/cards/design-gate.ts` — `findLockedDesignChoice`.
- `components/cards/builder-catalog.ts` — catálogo del builder sin `'use client'` (lo re-exporta `card-renderer.tsx`).
- `lib/analytics/compute.ts` — `loadAnalytics`, `computeAnalytics`, tipo `AnalyticsSummary`.
- `lib/billing/apple-sync.ts` — `decideApplePlan`, `applyAppleTransaction`.
- `lib/billing/billing-guard.ts` — `getActiveBilling(db, orgId, now)`.
- `lib/account/delete-account.ts` — `deleteAccount`.
- `app/api/mobile/v1/{me,register,catalog,cards,cards/[id],home,analytics,billing/apple,account}/route.ts`
- `app/api/webhooks/apple/route.ts`
- `app/embed/card-preview/{page.tsx,preview-client.tsx}`

**Paquetes**
- `packages/db/src/bearer.ts` — `createBearerClient(accessToken)`; export `@sellio/db/bearer`.
- `packages/db/supabase/migrations/20261203000001_apple_billing.sql`
- `packages/db/supabase/templates/confirmation.html` — añade el código de 6 dígitos.
- `packages/payments/src/apple/{products.ts,verify.ts}` — export `@sellio/payments/apple`.

**Contrato compartido**
- `docs/api/mobile-v1/README.md` y `docs/api/mobile-v1/fixtures/*.json`: las respuestas de ejemplo. Los tests web comprueban que la API responde con esa forma y los tests iOS las decodifican.

**iOS (`apps/ios`)**
- `project.yml` (XcodeGen), `Config/{Debug,Release}.xcconfig`, `Sellio/Resources/{Fonts,Assets.xcassets,PrivacyInfo.xcprivacy,Sellio.storekit}`
- `Sellio/App/` — `SellioApp.swift`, `RootRouter.swift`, `MainTabView.swift`
- `Sellio/Core/Design/` — `Theme.swift`, `Components.swift`
- `Sellio/Core/API/` — `APIClient.swift`, `Endpoint.swift`, `APIError.swift`, `Models.swift`
- `Sellio/Core/Auth/` — `SessionStore.swift`, `AuthService.swift`, `RegisterValidator.swift`
- `Sellio/Features/Auth/` — `WelcomeView`, `LoginView`, `RegisterView`, `VerifyCodeView`, `ForgotPasswordView`, `CashierNoticeView`
- `Sellio/Features/Home/` — `HomeView`, `HomeViewModel`
- `Sellio/Features/Stats/` — `StatsView`, `StatsViewModel`
- `Sellio/Features/Cards/` — `CardsListView`, `CardsViewModel`, `CardBuilderView`, `BuilderDraft`, `CardPreviewWebView`, `StampSymbols`
- `Sellio/Features/Plan/` — `PlanView`, `PlanViewModel`, `StoreService`
- `Sellio/Features/Settings/` — `SettingsView`, `DeleteAccountView`
- `SellioTests/` — un archivo de tests por ViewModel/servicio, más `Fixtures/` (copiados de `docs/api/mobile-v1/fixtures` en la build).

---

### Task 1: ADR, cliente bearer y `GET /me`

**Files:**
- Create: `docs/adr/0003-app-ios-nativa.md`, `packages/db/src/bearer.ts`, `apps/web/src/lib/mobile/http.ts`, `apps/web/src/lib/mobile/context.ts`, `apps/web/src/lib/mobile/me.ts`, `apps/web/src/app/api/mobile/v1/me/route.ts`, `docs/api/mobile-v1/README.md`, `docs/api/mobile-v1/fixtures/me.json`
- Modify: `packages/db/package.json` (export `./bearer`), `PRODUCT.md` (quitar "app nativa" de "Fuera de alcance en V1"; añadir "App de iPhone para el comercio")
- Test: `apps/web/src/app/api/mobile/v1/me/route.test.ts`

**Interfaces:**
- Produces:
  - `createBearerClient(accessToken: string): SupabaseClient<Database>`: `createClient` de `@supabase/supabase-js` con `global.headers.Authorization = 'Bearer ' + token` y `auth: { persistSession: false, autoRefreshToken: false }`.
  - `type MobileErrorCode = 'unauthorized' | 'forbidden' | 'not_found' | 'invalid_input' | 'trial_expired' | 'plan_limit' | 'plan_required' | 'locked_option' | 'managed_elsewhere' | 'server_error'`
  - `mobileJson<T>(data: T, status = 200): Response` y `mobileError(code: MobileErrorCode, message: string, status: number, field?: string): Response` (el body lleva `field` solo si viene).
  - `interface MobileContext { db: SupabaseClient<Database>; user: { id: string; email: string; fullName: string | null }; org: Organization; role: OrgRole }`
  - `getMobileContext(request: Request): Promise<{ ok: true; ctx: MobileContext } | { ok: false; response: Response }>`: sin bearer o token inválido (`db.auth.getUser(token)` falla) → 401 `unauthorized` "Tu sesión venció. Ingresa de nuevo."; sin org (`SupabaseOrganizationRepository.findForMember`) → 403 `forbidden` "No encontramos tu negocio."
  - `interface BillingSummary { provider: 'wompi' | 'apple' | null; status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete' | null; currentPeriodEnd: string | null; managedIn: 'web' | 'app_store' | null }`
  - `interface MeResponse { user: { id; email; fullName }; org: { id; name; slug; primaryColor }; role: OrgRole; plan: OrgPlan; tier: Tier; trialDaysLeft: number | null; trialExpired: boolean; billing: BillingSummary }` (`tier`, `trialDaysLeft`, `trialExpired` salen de `lib/trial.ts`; `managedIn` = `'app_store'` si provider apple y status active, `'web'` si wompi y active, si no `null`).
  - `buildMeResponse(ctx: MobileContext): Promise<MeResponse>`

- [ ] **Step 1: Escribir el ADR 0003** con el formato de `docs/adr/TEMPLATE.md`. Debe recoger: app nativa solo iPhone en SwiftUI (Android fuera por ahora; ~80% del mercado colombiano es Android, se acepta conscientemente); cobro dentro de la app con StoreKit 2 por la guideline 3.1.1 de Apple; Wompi sigue en la web; un solo `organizations.plan` alimentado por los dos proveedores; la vista previa se pinta con `WKWebView` para mantener la fidelidad de marca; la API es `/api/mobile/v1` con bearer de Supabase.

- [ ] **Step 2: Escribir los tests que fallan** en `me/route.test.ts` (mock de `@sellio/db/bearer` y de `@sellio/db/repositories` al estilo de `webhooks/wompi/route.test.ts`):

```ts
it('returns 401 without a bearer token', async () => {
  const res = await GET(new Request('https://app.sellio.test/api/mobile/v1/me'));
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: { code: 'unauthorized', message: 'Tu sesión venció. Ingresa de nuevo.' } });
});
it('returns 403 when the user has no organization', async () => { /* findForMember → null */ expect(res.status).toBe(403); });
it('matches the me.json fixture shape', async () => {
  const body = await res.json();
  expect(Object.keys(body).sort()).toEqual(Object.keys(fixture).sort());
  expect(Object.keys(body.billing).sort()).toEqual(Object.keys(fixture.billing).sort());
});
it('reports managedIn app_store for an active apple subscription', async () => { expect(body.billing.managedIn).toBe('app_store'); });
```

- [ ] **Step 3: Correrlos y verificar que fallan**
Run: `pnpm --filter @sellio/web test -- src/app/api/mobile/v1/me`
Expected: FAIL (`Cannot find module './route'`)

- [ ] **Step 4: Implementar** `bearer.ts`, `http.ts`, `context.ts`, `me.ts`, `me/route.ts` (`export async function GET(request: Request)`) y `fixtures/me.json` (org de ejemplo en plan `basic`, billing `wompi`/`active`). `README.md` lista cada endpoint, método, body, respuesta (link al fixture) y códigos de error. El proxy no necesita cambios: su `matcher` no cubre `/api`.

- [ ] **Step 5: Verificar** `pnpm --filter @sellio/web test -- src/app/api/mobile/v1/me` → PASS; `pnpm typecheck` → sin errores.

- [ ] **Step 6: Commit** `feat(api): base de la API móvil v1 y endpoint /me`

---

### Task 2: Registro desde la app con código de verificación

**Files:**
- Create: `apps/web/src/lib/auth/register-account.ts`, `apps/web/src/app/api/mobile/v1/register/route.ts`
- Modify: `apps/web/src/actions/auth/register.action.ts` (pasa a ser un envoltorio de `registerAccount` + `redirect('/verify-email')`), `packages/db/supabase/templates/confirmation.html` (añade "o escribe este código en la app: `{{ .Token }}`" debajo del botón)
- Test: `apps/web/src/lib/auth/register-account.test.ts`, `apps/web/src/app/api/mobile/v1/register/route.test.ts`

**Interfaces:**
- Consumes: `mobileJson`, `mobileError` (Task 1).
- Produces:
  - `registerSchema` (se mueve tal cual desde la acción, con los mismos mensajes).
  - `registerAccount(db: SupabaseClient<Database>, input: unknown): Promise<RegisterResult>` con `RegisterResult` como hoy (`{ ok: true } | { ok: false; error: string; field?: string }`). Contiene todo lo que hoy hace la acción (invitación, signUp, crear org con reintento de slug) menos el `redirect`.
  - `POST /api/mobile/v1/register` body `{ email, password, fullName, businessName }` → 201 `{ needsVerification: true, email }`; error de validación → 422 `invalid_input` con `field`; email ya registrado → 409 `invalid_input`, field `email`. La app **no** manda `inviteToken` (los invitados se registran por el link web). Usa un cliente anónimo sin cookies (`createClient` de `@supabase/supabase-js` con la anon key).

- [ ] **Step 1: Escribir los tests que fallan**

```ts
// register-account.test.ts
it('rejects a password without uppercase with the web message', async () => {
  expect(await registerAccount(db, { ...valid, password: 'abcdefg1' }))
    .toEqual({ ok: false, error: 'Debe tener al menos una mayúscula', field: 'password' });
});
it('requires businessName when there is no invite', async () => { /* field: 'businessName' */ });
it('retries with a suffixed slug when the slug is taken', async () => { expect(orgRepo.create).toHaveBeenCalledTimes(2); });
// register/route.test.ts
it('returns 201 needsVerification on success', ...);
it('returns 409 with field email when already registered', ...);
```

- [ ] **Step 2: Correrlos y verificar que fallan**: `pnpm --filter @sellio/web test -- register` → FAIL.
- [ ] **Step 3: Implementar** `register-account.ts`, adelgazar `register.action.ts` y crear la ruta. Actualizar el template de confirmación. Anotar en `docs/runbooks/deployment.md` que el mismo cambio hay que pegarlo en Supabase → Auth → Email Templates del proyecto en la nube.
- [ ] **Step 4: Verificar**: `pnpm --filter @sellio/web test` → PASS (incluye los tests existentes); `pnpm typecheck` → OK. Prueba manual en `/register` de la web: sigue redirigiendo a `/verify-email`.
- [ ] **Step 5: Commit** `feat(api): registro desde la app móvil con código de verificación`

---

### Task 3: Catálogo del builder y tarjetas (listar, crear, editar)

**Files:**
- Create: `apps/web/src/components/cards/builder-catalog.ts`, `apps/web/src/lib/cards/card-service.ts`, `apps/web/src/lib/cards/design-gate.ts`, `apps/web/src/app/api/mobile/v1/catalog/route.ts`, `apps/web/src/app/api/mobile/v1/cards/route.ts`, `apps/web/src/app/api/mobile/v1/cards/[id]/route.ts`, `docs/api/mobile-v1/fixtures/{catalog,cards,card}.json`
- Modify: `apps/web/src/components/cards/card-renderer.tsx` (mueve `TEMPLATES`, `FONTS`, `BASE_PALETTES`, `GRADIENT_STYLES`, `POINTS_STYLES`, `STAMP_SHAPES`, `SPECIAL_EFFECTS`, `TIER_ORDER`, `canUse` y los tipos que usan a `builder-catalog.ts` y los re-exporta; nada cambia para quien los importa), `apps/web/src/actions/cards/card.actions.ts` (`createCardAction`/`updateCardAction` pasan a ser envoltorios de `card-service`)
- Test: `apps/web/src/lib/cards/card-service.test.ts`, `apps/web/src/lib/cards/design-gate.test.ts`, `apps/web/src/app/api/mobile/v1/cards/route.test.ts`

**Interfaces:**
- Consumes: `getMobileContext`, `mobileJson`, `mobileError` (Task 1); `isTrialExpired`, `getEffectiveTier` de `lib/trial.ts`.
- Produces:
  - `builder-catalog.ts` sin `'use client'` ni imports de React/lucide. Añade `STAMP_ICON_CATALOG: Array<{ id: string; label: string; tier: Tier; category: string }>`, derivado de los datos de `STAMP_ICONS_EXTENDED` sin el componente `icon`.
  - `GET /api/mobile/v1/catalog` → `{ templates, fonts, palettes, gradientStyles, pointsStyles, stampShapes, specialEffects, stampIcons }`, cada item con `tier` cuando lo tenga.
  - `cardInputSchema` (el `cardSchema` actual, pero `design` como `z.record(z.unknown()).optional()` en vez de string; la acción web hace el `JSON.parse` antes de llamarlo).
  - `type CardInput = z.infer<typeof cardInputSchema>`
  - `createCardForUser(db, userId: string, input: unknown, opts: { surface: 'web' | 'app' }): Promise<CreateCardResult>`: mismas reglas y textos que hoy (prueba vencida, límite free 1 / basic 3, `onboarding_completed_at` en la primera tarjeta). El resultado de error añade `code: 'trial_expired' | 'plan_limit' | 'invalid_input' | 'server_error'` para que la API elija el status.
  - `updateCardForUser(db, userId: string, cardId: string, input: unknown, opts: { mergeDesign: boolean; surface: 'web' | 'app' }): Promise<CardActionResult & { code?: ... }>`: con `mergeDesign: true` guarda `mergeDesign(stored, incoming)`. La web sigue con `false` (reemplaza, como hoy).
  - `mergeDesign(stored: Record<string, unknown>, incoming: Record<string, unknown>): Record<string, unknown>`: merge superficial donde manda `incoming`.
  - `findLockedDesignChoice(next: Record<string, unknown>, previous: Record<string, unknown> | null, tier: Tier): string | null`: revisa `template`, `font`, `pointsStyle`, `stampShape` y `stampIcon` contra el catálogo y devuelve la etiqueta de la primera opción por encima del tier **que cambió** respecto a `previous` (una tarjeta vieja hecha con un plan más alto se puede seguir editando).
  - Rutas: `GET /cards` → `{ cards: CardDTO[] }`; `POST /cards` → 201 `CardDTO`; `GET /cards/[id]` → `CardDTO`; `PATCH /cards/[id]` → `CardDTO`. `CardDTO = { id, name, description, pointsPerCheckin, pointsForReward, rewardDescription, maxMembers, active, design, activeMembers, publicUrl }`, con `publicUrl = NEXT_PUBLIC_CARDS_URL + ruta pública de la tarjeta` (la misma que usa el link "ver tarjeta" de `card-detail-view.tsx`). Status: `trial_expired` → 402, `plan_limit` → 402, `locked_option` → 403 con "«<opción>» es del plan <Plan>.", `invalid_input` → 422, cajero → 403 `forbidden`, tarjeta de otra org → 404.

- [ ] **Step 1: Escribir los tests que fallan**

```ts
// card-service.test.ts
it('keeps web-only design keys on mobile update', async () => {
  stored.design = { template: 'classic', freeLayout: true, freeElems: [{ id: 'a' }], customFontUrl: 'https://x/f.woff2' };
  await updateCardForUser(db, 'u1', 'c1', { ...base, design: { template: 'bold' } }, { mergeDesign: true, surface: 'app' });
  expect(savedDesign).toEqual({ template: 'bold', freeLayout: true, freeElems: [{ id: 'a' }], customFontUrl: 'https://x/f.woff2' });
});
it('blocks the second card on free with the web message', async () => {
  expect(res).toMatchObject({ ok: false, code: 'plan_limit', error: 'Has alcanzado el límite de 1 tarjeta en el plan Gratuito. Por favor, actualiza tu plan en Facturación.' });
});
it('marks onboarding_completed_at on the first card', ...);
// design-gate.test.ts
it('rejects switching to an elite template on basic', () => expect(findLockedDesignChoice({ template: 'luxury' }, { template: 'classic' }, 'basic')).toBe('Luxury'));
it('allows keeping an elite template already saved', () => expect(findLockedDesignChoice({ template: 'luxury' }, { template: 'luxury' }, 'basic')).toBeNull());
// cards/route.test.ts
it('returns 402 when the trial expired', ...);
it('returns 403 forbidden for a cashier', ...);
it('returns 404 for a card of another org', ...);
```

El texto `plan_limit` de la API cambia "actualiza tu plan en Facturación" por "mejora tu plan en la pestaña Plan": `card-service` recibe `opts.surface: 'web' | 'app'` para elegir la frase final. Añade el test correspondiente.

- [ ] **Step 2: Correrlos y verificar que fallan**: `pnpm --filter @sellio/web test -- cards` → FAIL.
- [ ] **Step 3: Implementar** catálogo, servicio, gate y rutas; adelgazar `card.actions.ts`.
- [ ] **Step 4: Verificar**: `pnpm --filter @sellio/web test` y `pnpm typecheck` → PASS. Abrir el builder web (`/app/cards/<id>/builder`), cambiar plantilla y guardar: funciona igual que antes.
- [ ] **Step 5: Commit** `feat(api): catálogo del builder y tarjetas en la API móvil`

---

### Task 4: Inicio y estadísticas

**Files:**
- Create: `apps/web/src/lib/analytics/compute.ts`, `apps/web/src/app/api/mobile/v1/home/route.ts`, `apps/web/src/app/api/mobile/v1/analytics/route.ts`, `docs/api/mobile-v1/fixtures/{home,analytics}.json`
- Modify: `apps/web/src/app/app/(dashboard)/analytics/page.tsx` (la consulta y los cálculos pasan a `loadAnalytics`; la página solo pinta)
- Test: `apps/web/src/lib/analytics/compute.test.ts`, `apps/web/src/app/api/mobile/v1/analytics/route.test.ts`

**Interfaces:**
- Consumes: `getMobileContext` (Task 1); `loadHomeData` de `lib/dashboard/home-data.ts` (sin cambios).
- Produces:
  - `interface AnalyticsSummary { totalMembers; newThisMonth; checkinsThisMonth; pointsIssuedThisMonth; redemptionsThisMonth; activeMembers; activityRate; totalCustomers; membersByDay: {label; value}[]; txByHour: {label; value}[]; txByDayOfWeek: {label; value}[]; sourceBreakdown: {key; label; value}[]; cardStats: {...}[]; cohorts: {cohortMonth; newUsers; m1; m2; m3}[] }`: los mismos campos y cálculos que hoy hace la página. `sourceBreakdown` lleva `key` y no `color` (el color lo pone cada cliente).
  - `computeAnalytics(input: { cards; memberships; transactions; redemptionsThisMonth: number; totalCustomers: number; cohorts }, now: Date): AnalyticsSummary`: función pura.
  - `loadAnalytics(db, orgId: string, now: Date): Promise<AnalyticsSummary>`
  - `GET /home` → `HomeData` serializado (fechas en ISO; `null` se mantiene `null`). `timeZone` = `'America/Bogota'`.
  - `GET /analytics` → `AnalyticsSummary`; si el plan no es `elite`/`enterprise` → 403 `plan_required` "Las estadísticas avanzadas son del plan Elite." (misma condición `hasAnalytics` que la página).

- [ ] **Step 1: Escribir los tests que fallan**

```ts
it('counts only this month joins in newThisMonth', ...);
it('activityRate is 0 when there are no members', () => expect(computeAnalytics(empty, now).activityRate).toBe(0));
it('groups transactions by UTC hour into 24 buckets', () => expect(s.txByHour).toHaveLength(24));
it('returns 403 plan_required for basic', ...);
```

- [ ] **Step 2: Correrlos y verificar que fallan**: `pnpm --filter @sellio/web test -- analytics` → FAIL.
- [ ] **Step 3: Implementar** `compute.ts`, las dos rutas y el cambio en la página.
- [ ] **Step 4: Verificar**: tests → PASS; abrir `/app/analytics` con una org Elite de la seed: muestra las mismas cifras que antes del cambio.
- [ ] **Step 5: Commit** `feat(api): inicio y estadísticas en la API móvil`

---

### Task 5: Vista previa embebible de la tarjeta

**Files:**
- Create: `apps/web/src/app/embed/card-preview/page.tsx`, `apps/web/src/app/embed/card-preview/preview-client.tsx`
- Test: `tests/e2e/card-preview-embed.spec.ts`

**Interfaces:**
- Produces: la página `/embed/card-preview` es pública, no lee datos y pinta `<CardFromDesign design={…} primaryColor={…} W={…} H={…} />` sobre un fondo transparente, centrada y sin barras de scroll. Expone `window.sellioSetPreview(payload: { design: Record<string, unknown>; primaryColor: string; side: 'front' | 'back' }): void` y, cuando termina el primer render, avisa con `window.webkit?.messageHandlers?.sellioPreview?.postMessage('ready')`. El ancho de la tarjeta = `min(innerWidth - 32, 380)`, con proporción 380:230. Metadata `robots: { index: false }`.

- [ ] **Step 1: Escribir el test e2e que falla**

```ts
test('renders the card after sellioSetPreview', async ({ page }) => {
  await page.goto('/embed/card-preview');
  await page.evaluate(() => (window as any).sellioSetPreview({ design: { template: 'classic', cardName: 'Café Prueba' }, primaryColor: '#E8341A', side: 'front' }));
  await expect(page.getByText('Café Prueba')).toBeVisible();
});
```

- [ ] **Step 2: Correrlo y verificar que falla**: `pnpm test:e2e -- card-preview-embed` → FAIL (404).
- [ ] **Step 3: Implementar.** Si `CardFromDesign` no pinta el reverso, `side: 'back'` usa la misma composición de reverso que el builder (`backFaceBg` + datos del reverso). Si eso exige sacar lógica de `card-form.tsx`, extraerla a un componente `CardBackFromDesign` en `card-renderer.tsx`.
- [ ] **Step 4: Verificar**: e2e → PASS; captura de pantalla en el navegador del panel con el diseño de una tarjeta real de la seed, y compararla con su vista en el builder.
- [ ] **Step 5: Commit** `feat(web): vista previa de tarjeta embebible para la app iOS`

---

### Task 6: Cobro por App Store en el servidor

**Files:**
- Create: `packages/db/supabase/migrations/20261203000001_apple_billing.sql`, `packages/payments/src/apple/products.ts`, `packages/payments/src/apple/verify.ts`, `packages/payments/certs/AppleRootCA-G3.cer`, `apps/web/src/lib/billing/apple-sync.ts`, `apps/web/src/lib/billing/billing-guard.ts`, `apps/web/src/app/api/mobile/v1/billing/apple/route.ts`, `apps/web/src/app/api/webhooks/apple/route.ts`
- Modify: `packages/payments/package.json` (dependencia `@apple/app-store-server-library`, export `./apple`), `.env.example` y `scripts/check-env.mjs` (variables nuevas), `apps/web/src/actions/billing/billing.actions.ts` (se niega si App Store maneja el plan), `apps/web/src/components/settings/billing-content.tsx` (estado "Tu plan se paga con App Store. Para cambiarlo o cancelarlo, ve a Ajustes → Apple ID → Suscripciones en tu iPhone."), `packages/db/src/types.generated.ts` (regenerar)
- Test: `packages/payments/src/apple/products.test.ts`, `apps/web/src/lib/billing/apple-sync.test.ts`, `apps/web/src/app/api/mobile/v1/billing/apple/route.test.ts`, `apps/web/src/app/api/webhooks/apple/route.test.ts`, `apps/web/src/actions/billing/billing.actions.test.ts`

**Interfaces:**
- Produces:
  - Migración: `alter type payment_provider add value if not exists 'apple';` (en su propio archivo, sin otras sentencias que usen el valor nuevo en la misma transacción).
  - Env: `APPLE_IAP_BUNDLE_ID=co.sellio.app`, `APPLE_IAP_APP_APPLE_ID`, `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_PRIVATE_KEY`, `APPLE_IAP_ENVIRONMENT` (`Sandbox` | `Production`).
  - `APPLE_PRODUCT_PLAN: Record<string, 'basic' | 'elite'>` con los dos ids de Global Constraints; `planForProduct(productId: string): 'basic' | 'elite' | null`.
  - `interface AppleTx { originalTransactionId: string; transactionId: string; productId: string; appAccountToken: string | null; expiresDate: Date | null; revocationDate: Date | null; environment: 'Sandbox' | 'Production' }`
  - `verifyAppleTransaction(signedTransaction: string): Promise<AppleTx>` y `verifyAppleNotification(signedPayload: string): Promise<{ notificationUUID: string; type: string; subtype: string | null; transaction: AppleTx | null }>`, con `SignedDataVerifier` de la librería oficial y la raíz G3. Lanzan `AppleVerificationError` si la firma no valida.
  - `decideApplePlan(tx: AppleTx, now: Date): { plan: 'basic' | 'elite' | 'free'; status: 'active' | 'canceled' }`: revocada o vencida → `free`/`canceled`; si no, el plan del producto y `active`.
  - `applyAppleTransaction(adminDb, orgId: string, tx: AppleTx, now: Date): Promise<void>`: upsert en `subscriptions` (por `org_id`, `provider 'apple'`, `provider_subscription_id = originalTransactionId`, periodo hasta `expiresDate`), `organizations.plan` (y `trial_ends_at = null` si queda activo), e `invoices` con `provider_invoice_id = 'apple_' + transactionId` (ignorar el duplicado `23505`). El monto lo pone Apple; se guarda `amount_cents = 0` y `currency = 'COP'`, y se documenta que el monto real está en App Store Connect.
  - `getActiveBilling(db, orgId, now): Promise<{ provider: 'wompi' | 'apple'; currentPeriodEnd: Date } | null>`: suscripción con `status = 'active'` y `current_period_end > now`.
  - `POST /api/mobile/v1/billing/apple` body `{ signedTransaction: string }` → 200 `BillingSummary` (Task 1). 422 si la firma no valida; 403 `forbidden` si `tx.appAccountToken !== ctx.org.id` o si el rol no es `owner`; 409 `managed_elsewhere` "Tu plan ya se paga desde la web. Puedes seguir usándolo aquí." si `getActiveBilling` devuelve `wompi`.
  - `POST /api/webhooks/apple` (App Store Server Notifications V2): idempotencia con `webhook_events` (`provider 'apple'`, `event_id = notificationUUID`), igual que el webhook de Wompi. Busca la org por `subscriptions.provider_subscription_id = originalTransactionId` y, si no la encuentra, por `appAccountToken`. Tipos que aplican `applyAppleTransaction`: `SUBSCRIBED`, `DID_RENEW`, `DID_CHANGE_RENEWAL_PREF`, `EXPIRED`, `DID_FAIL_TO_RENEW` (status `past_due`, sin bajar el plan durante el periodo de gracia), `REFUND`, `REVOKE`. Los demás se registran y responden 200.
  - `createCheckoutSessionAction` devuelve `{ ok: false, error: 'Tu plan se paga con App Store desde tu iPhone. Cámbialo o cancélalo allí.' }` si `getActiveBilling` devuelve `apple`.

- [ ] **Step 1: Escribir los tests que fallan**

```ts
it('maps product ids to plans', () => { expect(planForProduct('co.sellio.app.elite.monthly')).toBe('elite'); expect(planForProduct('x')).toBeNull(); });
it('decideApplePlan returns free when revoked', ...);
it('decideApplePlan returns free when expiresDate is past', ...);
// billing/apple route
it('rejects a transaction for another org', async () => { /* appAccountToken = otra uuid */ expect(res.status).toBe(403); expect(applyAppleTransaction).not.toHaveBeenCalled(); });
it('rejects when a Wompi subscription is active', async () => { expect(res.status).toBe(409); });
it('activates elite and returns managedIn app_store', ...);
// webhook
it('ignores an already processed notification', async () => { /* webhook_events.processed_at set */ expect(applyAppleTransaction).not.toHaveBeenCalled(); });
it('downgrades to free on EXPIRED', ...);
it('keeps the plan and marks past_due on DID_FAIL_TO_RENEW', ...);
// billing.actions
it('refuses checkout while App Store manages the plan', ...);
```

- [ ] **Step 2: Correrlos y verificar que fallan**: `pnpm test -- apple billing` → FAIL.
- [ ] **Step 3: Implementar.** Instalar con `pnpm --filter @sellio/payments add @apple/app-store-server-library`. Aplicar la migración en local (`pnpm db:reset`) y regenerar tipos (`pnpm db:types`).
- [ ] **Step 4: Verificar**: `pnpm verify` → PASS.
- [ ] **Step 5: Commit** `feat(billing): suscripciones por App Store junto a Wompi`

---

### Task 7: Borrar la cuenta desde la app

Apple exige que una app donde se crean cuentas también deje borrarlas (guideline 5.1.1(v)).

**Files:**
- Create: `apps/web/src/lib/account/delete-account.ts`, `apps/web/src/app/api/mobile/v1/account/route.ts`
- Test: `apps/web/src/lib/account/delete-account.test.ts`

**Interfaces:**
- Consumes: `getMobileContext` (Task 1); `createAdminClient`.
- Produces:
  - `deleteAccount(adminDb, ctx: MobileContext, confirmName: string): Promise<{ ok: true } | { ok: false; code: 'invalid_input'; error: string }>`. Si `confirmName.trim()` no es igual a `ctx.org.name` → "Escribe el nombre de tu negocio tal cual para confirmar.". Owner: borra la organización (sus tablas caen en cascada) y luego el usuario (`adminDb.auth.admin.deleteUser`). Admin o cajero: borra su fila de `organization_members` y luego el usuario.
  - `DELETE /api/mobile/v1/account` body `{ confirmName }` → 204, o 422.

- [ ] **Step 1: Escribir los tests que fallan**: `rejects a wrong confirmation name without deleting`, `owner deletes the organization before the user`, `admin only leaves the organization`.
- [ ] **Step 2: Verificar que fallan**: `pnpm --filter @sellio/web test -- delete-account` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar** → PASS.
- [ ] **Step 5: Commit** `feat(api): borrar cuenta desde la app`

---

### Task 8: Proyecto iOS, tema, cliente de API y sesión

**Files:**
- Create: `apps/ios/project.yml`, `apps/ios/Config/Debug.xcconfig`, `apps/ios/Config/Release.xcconfig`, `apps/ios/Sellio/App/SellioApp.swift`, `apps/ios/Sellio/Core/Design/Theme.swift`, `apps/ios/Sellio/Core/Design/Components.swift`, `apps/ios/Sellio/Core/API/{APIClient,Endpoint,APIError,Models}.swift`, `apps/ios/Sellio/Core/Auth/{SessionStore,AuthService}.swift`, `apps/ios/Sellio/Resources/Fonts/` (Syne-ExtraBold.ttf, Syne-Bold.ttf, SpaceGrotesk-Regular.ttf, SpaceGrotesk-Medium.ttf, SpaceGrotesk-Bold.ttf, OFL.txt), `apps/ios/SellioTests/{APIClientTests,ModelsDecodingTests}.swift`, `apps/ios/README.md`
- Modify: `.gitignore` (`apps/ios/*.xcodeproj`, `apps/ios/build/`, `apps/ios/Config/*.local.xcconfig`)

**Interfaces:**
- Consumes: fixtures de `docs/api/mobile-v1/fixtures` (Tasks 1–4), que `project.yml` copia como recursos del target de tests.
- Produces:
  - `project.yml`: target `Sellio` (app, iOS 18.0, bundle `co.sellio.app`, `UIUserInterfaceStyle = Dark`, solo iPhone, `UIAppFonts` con las fuentes), target `SellioTests` (Swift Testing), paquete SPM `https://github.com/supabase/supabase-swift` `from: 2.0.0` (producto `Supabase`). Las xcconfig definen `API_BASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` y las pasan al Info.plist. `Debug.xcconfig` incluye `#include? "Debug.local.xcconfig"` para valores locales.
  - `enum Theme`: colores de Global Constraints como `Color` (`bg`, `surface`, `surfaceRaised`, `coral`, `fg`, `muted`, `error`, `success`), `static func display(_ size: CGFloat) -> Font` (Syne ExtraBold), `static func body(_ style: Font.TextStyle) -> Font` (Space Grotesk, escala con Dynamic Type), radios `input = 10`, `md = 14`, `card = 20`, `sheet = 28`.
  - `Components.swift`: `PrimaryButton(title:isLoading:action:)` (coral, alto 52, radio 14), `SellioTextField(label:text:error:kind:)` (`kind`: `.email`, `.password`, `.name`, `.number`), `KpiTile(label:value:sub:)` (`value: Int?`; `nil` se pinta "—"), `EmptyState(title:message:)`.
  - `struct APIError: Error, Decodable { let code: String; let message: String; let field: String? }`
  - `struct Endpoint<Response: Decodable> { method: String; path: String; body: Encodable? }` con constructores estáticos por cada ruta de `docs/api/mobile-v1/README.md`.
  - `protocol APIClientProtocol { func send<R: Decodable>(_ e: Endpoint<R>) async throws -> R }`; `final class APIClient: APIClientProtocol` con `init(baseURL: URL, tokenProvider: @escaping () async throws -> String, onUnauthorized: @escaping @MainActor () -> Void, session: URLSession = .shared)`. Decodifica fechas ISO-8601 con fracciones. Si la respuesta es 401, llama `onUnauthorized` y lanza `APIError(code: "unauthorized", …)`. Para los otros no-2xx decodifica `{ error: APIError }`.
  - `Models.swift`: `Me`, `BillingSummary`, `Card`, `CardInput`, `Catalog`, `HomeData`, `AnalyticsSummary`, `Plan`/`Tier` como `enum String: Codable` (con caso `unknown` para valores nuevos), `enum ManagedIn: String, Codable { case web; case appStore = "app_store" }`.
  - `@MainActor @Observable final class SessionStore`: `enum State { case loading, signedOut(notice: String?), needsVerification(email: String), signedIn(Me) }`; `func bootstrap() async` (si hay sesión guardada, llama `/me`), `func signOut(notice: String?) async`, `func refreshMe() async`.
  - `protocol AuthServiceProtocol` con `signIn(email:password:)`, `signUp(_ input: RegisterInput) async throws` (llama `POST /register`), `verify(email:code:)` (`supabase.auth.verifyOTP(email:token:type: .signup)`), `sendPasswordReset(email:)` (`resetPasswordForEmail` con `redirectTo` = `API_BASE_URL + "/reset-password"`), `accessToken() async throws -> String` (`supabase.auth.session.accessToken`; la librería refresca el token y lo guarda en el Keychain).

- [ ] **Step 1: Generar el proyecto y verificar que compila vacío**
Run: `cd apps/ios && xcodegen generate && xcodebuild -scheme Sellio -destination 'platform=iOS Simulator,name=iPhone 17 Pro' build`
Expected: `** BUILD SUCCEEDED **`

- [ ] **Step 2: Escribir los tests que fallan**

```swift
@Test func decodesMeFixture() throws {
  let me = try JSONDecoder.sellio.decode(Me.self, from: fixture("me"))
  #expect(me.plan == .basic)
  #expect(me.billing.managedIn == .web)
}
@Test func decodesHomeWithNullFigures() throws { /* visitsToday null → nil */ }
@Test func signsOutOn401() async throws {
  var called = false
  let client = APIClient(baseURL: url, tokenProvider: { "t" }, onUnauthorized: { called = true }, session: .stub(status: 401))
  await #expect(throws: APIError.self) { try await client.send(.me) }
  #expect(called)
}
@Test func surfacesServerErrorMessage() async throws { /* 402 trial_expired → APIError.message en español */ }
```

- [ ] **Step 3: Correrlos y verificar que fallan**
Run: `xcodebuild test -scheme Sellio -destination 'platform=iOS Simulator,name=iPhone 17 Pro'`
Expected: FAIL (tipos no definidos)

- [ ] **Step 4: Implementar** Theme, Components, API, Models, SessionStore y AuthService. `URLSession.stub(status:)` es un `URLProtocol` de test dentro de `SellioTests`. `apps/ios/README.md`: cómo instalar XcodeGen, crear `Debug.local.xcconfig` y apuntar a `http://localhost:3000` desde el simulador.
- [ ] **Step 5: Verificar** → `** TEST SUCCEEDED **`
- [ ] **Step 6: Commit** `feat(ios): proyecto SwiftUI, tema Sellio, cliente de API y sesión`

---

### Task 9: Bienvenida, login, registro y verificación

**Files:**
- Create: `apps/ios/Sellio/App/RootRouter.swift`, `apps/ios/Sellio/App/MainTabView.swift` (con pestañas vacías por ahora), `apps/ios/Sellio/Core/Auth/RegisterValidator.swift`, `apps/ios/Sellio/Features/Auth/{WelcomeView,LoginView,RegisterView,VerifyCodeView,ForgotPasswordView,CashierNoticeView}.swift`
- Test: `apps/ios/SellioTests/{RegisterValidatorTests,RootRouterTests,AuthFlowTests}.swift`

**Interfaces:**
- Consumes: `SessionStore`, `AuthServiceProtocol`, `APIError` (Task 8).
- Produces:
  - `enum RootDestination: Equatable { case loading, welcome(notice: String?), verify(email: String), cashierNotice, main(trialExpired: Bool) }`; `static func destination(for state: SessionStore.State) -> RootDestination` (función pura; `signedIn` con `role == .cashier` → `cashierNotice`).
  - `RegisterValidator.validate(_ input: RegisterInput) -> [Field: String]` con los mensajes exactos del servidor ("Ingresa un email válido", "Mínimo 8 caracteres", "Debe tener al menos una mayúscula", "Debe tener al menos un número", "Ingresa tu nombre completo", "Ingresa el nombre de tu negocio").
  - Pantallas:
    - `WelcomeView`: logo Sellio, titular en Syne ("Tu tarjeta de puntos, desde el bolsillo"), botones "Crear cuenta" (primario) e "Ya tengo cuenta".
    - `RegisterView`: nombre, negocio, email, contraseña (con los requisitos visibles mientras se escribe) y un texto con los links a Términos y Privacidad.
    - `VerifyCodeView`: 6 dígitos con `textContentType(.oneTimeCode)`, botón "Reenviar código" con espera de 60 s. Al verificar, `bootstrap()`.
    - `LoginView`: email y contraseña, "¿Olvidaste tu contraseña?". Si el servidor responde "Confirma tu email antes de ingresar", lleva a `VerifyCodeView`.
    - `ForgotPasswordView`: email, y un aviso de que el link llega al correo y se abre en el navegador.
    - `CashierNoticeView`: "Esta app es para dueños y administradores. La caja sigue en app.sellio.co desde el navegador del local." y un botón "Cerrar sesión".

- [ ] **Step 1: Escribir los tests que fallan**

```swift
@Test func passwordWithoutUppercase() { #expect(RegisterValidator.validate(.stub(password: "abcdefg1"))[.password] == "Debe tener al menos una mayúscula") }
@Test func routesCashierToNotice() { #expect(RootRouter.destination(for: .signedIn(.stub(role: .cashier))) == .cashierNotice) }
@Test func routesExpiredTrialToMainWithFlag() { #expect(RootRouter.destination(for: .signedIn(.stub(trialExpired: true))) == .main(trialExpired: true)) }
@Test func registerSuccessGoesToVerify() async { /* AuthService fake → state == .needsVerification("a@b.co") */ }
@Test func unconfirmedLoginGoesToVerify() async { ... }
```

- [ ] **Step 2: Verificar que fallan** (`xcodebuild test …`) → FAIL.
- [ ] **Step 3: Implementar.** Cada pantalla tiene un `#Preview` con datos falsos.
- [ ] **Step 4: Verificar**: tests → PASS. Luego, en el simulador contra `localhost:3000` con Supabase local (Inbucket en `:54324` para leer el código): crear cuenta → código → entra a la app; cerrar sesión → login. Tomar capturas de cada pantalla.
- [ ] **Step 5: Commit** `feat(ios): registro, verificación por código e inicio de sesión`

---

### Task 10: Pestañas Inicio y Estadísticas

**Files:**
- Create: `apps/ios/Sellio/Features/Home/{HomeView,HomeViewModel}.swift`, `apps/ios/Sellio/Features/Stats/{StatsView,StatsViewModel}.swift`
- Modify: `apps/ios/Sellio/App/MainTabView.swift`
- Test: `apps/ios/SellioTests/{HomeViewModelTests,StatsViewModelTests}.swift`

**Interfaces:**
- Consumes: `APIClientProtocol`, `HomeData`, `AnalyticsSummary`, `Me` (Task 8).
- Produces:
  - `MainTabView`: pestañas **Inicio** (`house`), **Tarjetas** (`creditcard`), **Estadísticas** (`chart.bar`), **Plan** (`crown`). Ajustes se abre con un ícono de engranaje en la barra de Inicio. Con `trialExpired` arranca en Plan, con un banner "Tu prueba gratuita terminó. Elige un plan para seguir creando tarjetas."
  - `@MainActor @Observable final class HomeViewModel { enum Phase { case loading, loaded(HomeData), failed(String) }; func load() async }`: `pull-to-refresh` vuelve a llamar `load()`.
  - `HomeView`: saludo con el nombre del negocio, 4 `KpiTile` (Visitas hoy · Puntos en 7 días · Clientes que volvieron en 30 días · Clientes registrados) y la lista de movimientos recientes (cliente, puntos con signo, hace cuánto, tachado si se deshizo). Si no hay tarjetas: `EmptyState` con el botón "Crear mi primera tarjeta", que lleva a Tarjetas.
  - `StatsViewModel.Phase` añade `locked` cuando la API responde `plan_required`.
  - `StatsView`: KPIs del mes, barras de altas por día (Swift Charts, `BarMark` coral), actividad por hora y por día de la semana, origen de los puntos, tabla por tarjeta y cohortes. `locked` → una vista con lo que se desbloquea con Elite y el botón "Ver planes", que cambia a la pestaña Plan.

- [ ] **Step 1: Escribir los tests que fallan**: `homeLoadsFixture`, `homeShowsFailureMessage` (APIError → `failed(message)`), `statsLockedOnPlanRequired`, `statsLoadedFromFixture`.
- [ ] **Step 2: Verificar que fallan** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar**: tests → PASS; en el simulador, con una org Elite y otra Basic de la seed: cifras iguales a las de la web, y Basic ve la pantalla bloqueada. Capturas.
- [ ] **Step 5: Commit** `feat(ios): inicio y estadísticas`

---

### Task 11: Pestaña Tarjetas y builder

**Files:**
- Create: `apps/ios/Sellio/Features/Cards/{CardsListView,CardsViewModel,CardBuilderView,BuilderDraft,CardPreviewWebView,StampSymbols}.swift`
- Modify: `apps/ios/Sellio/App/MainTabView.swift`
- Test: `apps/ios/SellioTests/{BuilderDraftTests,CardsViewModelTests}.swift`

**Interfaces:**
- Consumes: `Card`, `CardInput`, `Catalog`, `Tier` (Task 8); `/catalog`, `/cards`, `/cards/{id}` (Task 3); `/embed/card-preview` (Task 5).
- Produces:
  - `struct BuilderDraft: Equatable`: campos de la tarjeta (`name`, `rewardDescription`, `pointsPerCheckin` = 1, `pointsForReward` = 10, `maxMembers: Int?`) y del diseño que edita la app: `cardType`, `template`, `palette`, `gradientStyle`, `font`, `businessName`, `cardName`, `pointsStyle`, `stampIcon`, `stampShape`, `showBadge`, `badgeText`, `showMemberNum`, `specialEffect`. `init(card: Card?)`, `func designPatch() -> [String: JSONValue]` (solo esas claves; el servidor hace el merge) y `func validationErrors() -> [Field: String]` (mismos mensajes que `cardSchema`).
  - `func isLocked(_ requiredTier: Tier, current: Tier) -> Bool` (mismo orden que `TIER_ORDER`).
  - `CardsViewModel`: `load()`, `save(draft:editing:) async -> Result<Card, APIError>`. Los errores `plan_limit`/`trial_expired` muestran el mensaje del servidor con el botón "Ver planes".
  - `CardsListView`: lista de tarjetas con miniatura (la misma vista previa web en tamaño chico, o el color primario si no ha cargado), nombre, miembros activos y "Compartir link" (`ShareLink` con `publicUrl`). Botón "+ Nueva tarjeta".
  - `CardBuilderView`: vista previa arriba (fija, alto ≈ 40% de la pantalla, con un toque se voltea entre frente y reverso) y abajo un panel por pasos con `Picker(.segmented)`: **Básico** (nombre, tipo puntos/sellos, recompensa, puntos por visita, puntos para el premio), **Estilo** (plantilla, paleta, estilo de fondo, efecto), **Texto** (fuente, nombre del negocio, insignia, número de miembro), **Sellos/Puntos** (estilo de puntos o ícono y forma del sello). Las opciones bloqueadas muestran un candado y el plan que las desbloquea; al tocarlas aparece "Disponible en el plan Elite" con el botón "Ver planes". El botón "Guardar" está siempre visible abajo. Si la tarjeta tiene modo libre (`freeLayout == true`) aparece el aviso "Esta tarjeta usa el modo libre: ajústalo desde el computador. Aquí puedes cambiar el resto." y la app no toca esas claves.
  - `CardPreviewWebView: UIViewRepresentable` carga `API_BASE_URL/embed/card-preview` con fondo transparente, sin scroll, y llama `sellioSetPreview` cada vez que el draft cambia (con un debounce de 150 ms), después de recibir `ready` por `sellioPreview`. Sin conexión: placeholder con el color primario y el nombre.
  - `StampSymbols.symbol(for id: String) -> String`: mapeo a SF Symbols para el selector (`coffee` → `cup.and.saucer.fill`, `star` → `star.fill`, `heart` → `heart.fill`, `gift` → `gift.fill`…; el resto → `circle.fill`). En la tarjeta el ícono real lo pinta la vista previa web.

- [ ] **Step 1: Escribir los tests que fallan**

```swift
@Test func designPatchOnlyContainsAppKeys() {
  let d = BuilderDraft(card: .stub(design: ["template": "classic", "freeElems": [["id": "a"]]]))
  #expect(d.designPatch()["freeElems"] == nil)
  #expect(d.designPatch()["template"] == "classic")
}
@Test func rejectsZeroPointsPerVisit() { #expect(BuilderDraft.stub(pointsPerCheckin: 0).validationErrors()[.pointsPerCheckin] == "Mínimo 1 punto por visita") }
@Test func eliteTemplateLockedOnBasic() { #expect(isLocked(.elite, current: .basic)) }
@Test func planLimitErrorOffersPlans() async { /* fake API 402 plan_limit → vm.alert.showsPlansButton */ }
```

- [ ] **Step 2: Verificar que fallan** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar**: tests → PASS. En el simulador: crear una tarjeta desde cero, editar una tarjeta hecha en la web con modo libre y comprobar en el builder web que el modo libre sigue intacto; con un plan free, intentar crear la segunda tarjeta y ver el mensaje. Capturas de la vista previa al lado de la misma tarjeta en el builder web.
- [ ] **Step 5: Commit** `feat(ios): tarjetas y builder con vista previa real`

---

### Task 12: Pestaña Plan (StoreKit 2) y Ajustes

**Files:**
- Create: `apps/ios/Sellio/Features/Plan/{PlanView,PlanViewModel,StoreService}.swift`, `apps/ios/Sellio/Features/Settings/{SettingsView,DeleteAccountView}.swift`, `apps/ios/Sellio/Resources/Sellio.storekit`
- Modify: `apps/ios/Sellio/App/SellioApp.swift` (arranca `StoreService.listenForTransactions()`), `apps/ios/project.yml` (archivo StoreKit en el esquema de Debug)
- Test: `apps/ios/SellioTests/{PlanViewModelTests,StoreServiceTests}.swift`

**Interfaces:**
- Consumes: `Me`, `BillingSummary` (Task 8); `POST /billing/apple` (Task 6); `DELETE /account` (Task 7).
- Produces:
  - `Sellio.storekit`: grupo "Planes Sellio" con los dos productos de Global Constraints, renovación mensual y precios de prueba en COP.
  - `protocol StoreServiceProtocol { func products() async throws -> [Product]; func purchase(_ p: Product, orgId: UUID) async throws -> PurchaseOutcome; func restore() async throws -> [String]; func listenForTransactions() -> Task<Void, Never> }`; `enum PurchaseOutcome { case synced(BillingSummary), pending, cancelled }`.
  - `StoreService`: `purchase` usa `.appAccountToken(orgId)`. Con `.verified(tx)` manda `jwsRepresentation` a `POST /billing/apple` y **solo después de un 200** llama `tx.finish()`; si el servidor falla, la transacción queda sin terminar y `Transaction.updates` la reintenta en el próximo arranque. `restore()` = `AppStore.sync()` y luego manda cada `Transaction.currentEntitlements` verificada.
  - `PlanViewModel`: `enum Mode { case purchasable([PlanOffer]), managedOnWeb(planName: String, periodEnd: Date?), managedInAppStore(planName: String, periodEnd: Date?), enterprise }`, calculado por `static func mode(for me: Me, offers: [PlanOffer] = []) -> Mode` a partir de `Me.billing`/`Me.plan`. `PlanOffer = { plan: Plan, product: Product, isCurrent: Bool }`. Después de una compra o restauración llama `session.refreshMe()`.
  - `PlanView`: plan actual (con los días de prueba si aplica) y tarjetas Basic/Elite con lo que incluye cada una (límite de tarjetas y clientes de `PLAN_CUSTOMER_LIMIT`, estadísticas avanzadas y campañas en Elite), precio `displayPrice` + "/mes" y botón "Suscribirme". Debajo: "Restaurar compras", "Administrar suscripción" (`.manageSubscriptionsSheet`, solo en `managedInAppStore`), el texto legal de renovación automática y los links a Términos y Privacidad (los tres son requisito de App Review). En `managedOnWeb`: "Tu plan Elite se paga desde la web. Aquí puedes usar todo lo que incluye.", sin botones de compra ni links. En `enterprise`: solo el nombre del plan.
  - `SettingsView`: nombre, email, negocio, "Cerrar sesión" y "Borrar mi cuenta".
  - `DeleteAccountView`: explica qué se borra (el negocio, sus tarjetas y sus clientes si eres dueño), pide escribir el nombre del negocio y, si `managedIn == .appStore`, avisa "Borrar la cuenta no cancela tu suscripción de Apple. Cancélala en Administrar suscripción." con el botón que abre la hoja. Llama `DELETE /account` y luego `signOut`.

- [ ] **Step 1: Escribir los tests que fallan** (`SKTestSession(configurationFileNamed: "Sellio")`, `resetToDefaultState()`, `disableDialogs = true`):

```swift
@Test func hidesPurchaseWhenManagedOnWeb() { #expect(PlanViewModel.mode(for: .stub(billing: .wompiActive)) == .managedOnWeb(planName: "Elite", periodEnd: date)) }
@Test func purchaseFinishesOnlyAfterServerSync() async throws {
  let api = FakeAPI(billingAppleResult: .failure(.server)); /* compra */
  #expect(try await unfinishedTransactionsCount() == 1)
}
@Test func purchaseSendsOrgIdAsAppAccountToken() async throws { /* FakeAPI recibe un JWS con appAccountToken == orgId */ }
@Test func restoreSyncsCurrentEntitlements() async throws { ... }
@Test func deleteRequiresExactBusinessName() async { ... }
```

- [ ] **Step 2: Verificar que fallan** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar**: tests → PASS. En el simulador con el archivo StoreKit: comprar Basic, subir a Elite, verificar en la web que el plan cambió y que `/app/settings/billing` dice "se paga con App Store", restaurar, y borrar una cuenta de prueba. Capturas.
- [ ] **Step 5: Commit** `feat(ios): plan con App Store, ajustes y borrar cuenta`

---

### Task 13: Listo para TestFlight

**Files:**
- Create: `apps/ios/Sellio/Resources/PrivacyInfo.xcprivacy`, `apps/ios/Sellio/Resources/Assets.xcassets/AppIcon.appiconset` (ícono 1024 a partir del logo actual de Sellio, sin modificarlo), `docs/runbooks/ios-release.md`, `.github/workflows/ios.yml`
- Modify: `apps/ios/project.yml` (versión 1.0.0, build 1, `ITSAppUsesNonExemptEncryption = NO`)

**Interfaces:**
- Produces:
  - `PrivacyInfo.xcprivacy`: datos recogidos (email, nombre, identificador de usuario: funcionalidad de la app y sin rastreo) y las API de razón requerida que use la app (`UserDefaults`: `CA92.1`).
  - `ios-release.md`, la lista de lo que Javier hace a mano: Apple Developer Program (el mismo equipo del Pass Type ID de Wallet); App ID `co.sellio.app`; en App Store Connect, la app, el grupo "Planes Sellio" con los dos productos y precios en COP (elegir el precio de Apple más cercano a $35.000 y $95.000 y decidir si se absorbe la comisión; inscribirse en el App Store Small Business Program para que sea del 15%); la clave de App Store Server API (`APPLE_IAP_*` en Vercel); la URL de notificaciones V2 `https://app.sellio.co/api/webhooks/apple` (producción y sandbox); la cuenta demo para App Review (org Elite con tarjetas y datos); las notas para el revisor (la app es para comercios, explicar cómo probar la compra); confirmar que las páginas de Términos y Privacidad existen en sellio.co; el texto de la ficha y las capturas de 6.9".
  - `ios.yml`: en `macos-latest` corre `brew install xcodegen`, `xcodegen generate` y `xcodebuild test` solo cuando cambia `apps/ios/**`.

- [ ] **Step 1: Escribir los archivos.**
- [ ] **Step 2: Verificar**: `xcodebuild -scheme Sellio -configuration Release -destination 'generic/platform=iOS' archive -archivePath build/Sellio.xcarchive CODE_SIGNING_ALLOWED=NO` → `** ARCHIVE SUCCEEDED **`; `xcodebuild test …` → PASS.
- [ ] **Step 3: Commit** `chore(ios): manifiesto de privacidad, ícono, CI y runbook de publicación`

---

## Notas para quien ejecute

- Los Tasks 1–7 (web) no dependen del proyecto iOS y se pueden mergear y desplegar antes; la web sigue funcionando igual.
- Los Tasks 8–12 necesitan la API corriendo en local (`pnpm dev` + `supabase start`). Desde el simulador, `localhost` es la Mac.
- El cobro real (Task 12 contra sandbox de Apple, y producción) depende de que Javier complete `ios-release.md`; hasta entonces todo se prueba con el archivo `.storekit`.
