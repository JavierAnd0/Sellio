# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Sellio: tarjetas de sellos y puntos digitales para comercios en Colombia. El producto, los textos y los commits están en español (Colombia). Lee `PRODUCT.md` (usuarios y propósito) y `DESIGN.md` (tokens y reglas visuales) antes de tocar UI. Las convenciones de equipo están en `CONTRIBUTING.md`, y las decisiones de arquitectura en `docs/adr/`.

## Comandos

pnpm 9 + Turborepo. Node `>=20.11`; la versión exacta está en `.nvmrc`.

```bash
pnpm install
pnpm dev                                   # web en :3000, cards en :3001
pnpm verify                                # lint + typecheck + test + build (lo mismo que CI)
pnpm turbo run test lint typecheck --filter=@sellio/web    # un solo paquete
pnpm --filter @sellio/web exec vitest run src/lib/trial.test.ts   # un solo archivo de test
pnpm --filter @sellio/web exec vitest run -t "nombre del test"    # un solo test por nombre
pnpm test:e2e                              # Playwright (tests/e2e); levanta web y cards o reusa los que ya corren
pnpm env:check                             # valida las variables de entorno (CI lo corre)
pnpm format                                # prettier (el hook de pre-commit ya corre prettier + eslint --fix)
pnpm --filter @sellio/emails dev           # vista previa de los correos en :3002
pnpm --filter @sellio/wallet-render icons  # regenera src/stamp-icons.ts; córrelo tras subir lucide-react
```

Para correr e2e contra un despliegue: `PLAYWRIGHT_BASE_URL=<url> pnpm test:e2e` (no levanta servidores). Husky + commitlint rechazan commits que no sigan Conventional Commits.

CI (`.github/workflows/ci.yml`) corre `pnpm turbo run lint typecheck test build --filter=[origin/main]`, es decir, solo los paquetes que cambiaron respecto a main. La app iOS tiene su propio workflow (`ios.yml`).

Base de datos local: Supabase CLI. El proyecto vive en `packages/db/supabase` (`project_id = "sellio-dev"`, API en 54321, Postgres en 54322).

```bash
pnpm db:migrate     # supabase db push
pnpm db:reset
pnpm db:types       # escribe src/types.generated.ts
pnpm db:seed        # datos de prueba (packages/db/scripts/seed.ts)
pnpm --filter @sellio/db verify-rls   # revisa que las tablas tengan RLS (pide NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY)
```

Para aplicar una sola migración al Postgres local: `docker exec -i supabase_db_sellio-dev psql -U postgres -d postgres < archivo.sql`.

## Arquitectura

Dos apps Next.js (App Router, Next 16, Tailwind 3.4) y una app iOS sobre paquetes compartidos:

- **`apps/web`** (app.sellio.co): panel del comercio y landing pública.
  - Rutas: `app/app/(dashboard)`, el editor de tarjetas en `app/app/(builder)`, `(onboarding)`, `(auth)` + `auth/callback`, `admin/`, `embed/card-preview`, `privacy`/`terms`.
  - `app/api/mobile/v1/*`: API REST para la app iOS, autenticada con el token bearer de Supabase.
  - `app/api/webhooks`: Wompi y App Store.
  - Mutaciones: server actions en `src/actions/**`.
  - Reglas de negocio: `src/lib/**`. Por ejemplo, `lib/cards/card-service.ts` la comparten las server actions y la API móvil.
  - Autenticación y permisos por rol (el cajero tiene rutas limitadas): `src/proxy.ts`.
- **`apps/cards`** (s.sellio.co): lo que ve el cliente final, sin cuenta.
  - `check-in/[orgSlug]`: inscripción y suma por QR, con Turnstile y consentimiento de la Ley 1581.
  - `[slug]`: la tarjeta del cliente.
  - `api/wallet/*`: genera el pase de Apple (`lib/apple-pass.ts`) y el de Google, y sirve sus imágenes.
- **`apps/ios`**: SwiftUI, se genera con XcodeGen desde `project.yml` (el `.xcodeproj` no se versiona). Solo habla con `/api/mobile/v1`; el contrato está en `docs/api/mobile-v1/`. Ignora los campos que no conoce, así que al cambiar un endpoint no se deben romper ni renombrar los campos que ya existen.
- **`packages/domain`**: lógica pura con zod y sin I/O.
  - Entidades y puertos (`domain/card`, …), reglas de puntos y premios (`points/`), planes y tiers.
  - Constantes de marca como `SELLIO_BRAND_TEXT`.
  - `PLAN_PRICE_COP` es la única fuente del precio de cada plan.
- **`packages/db`**: clientes de Supabase por contexto, con subpaths:
  - `./server`: sesión por cookies, respeta RLS.
  - `./admin`: service role.
  - `./bearer`: API móvil.
  - `./client`: navegador.
  - También tiene repositorios (`./repositories`, que mapean filas a entidades de dominio) y la integración con Wallet (`apple-wallet`, `google-wallet`, `wallet-campaigns`).
- **`packages/wallet-render`**: una sola fuente para que el frente del pase se vea igual en Apple, en Google y en la vista previa «Así se ve en Wallet» del panel.
  - `resolveWalletDesign` convierte el JSON `cards.design` en colores y tipo de tarjeta.
  - Además arma los campos, la franja de sellos en SVG y el frente de Google.
- **`packages/payments`**: el proveedor Wompi (cobros web, 30 días por pago) y la verificación de App Store.
- **`packages/ui`**, **`packages/emails`** (React Email + Resend) y **`packages/config`** (TS, ESLint y Tailwind compartidos).

### Conceptos que cruzan varios archivos

- **Diseño de la tarjeta.** Es el JSON libre `cards.design`, que escribe el editor (`components/cards/card-form.tsx`).
  - Claves: `cardType` ('stamps' | 'points'; si falta, es stamps), `template`, `palette`, `primaryColor`, `stampIcon`, `pointsStyle`, `showBadge`, `badgeText`, `showMemberNum`, etc.
  - El panel lo pinta con `CardFromDesign`/`resolveCardDesign` (`components/cards/card-renderer.tsx`).
  - Wallet y la app de tarjetas lo leen con `resolveWalletDesign`.
  - El tipo de tarjeta no cambia después de creada. Las de sellos suman 1 por visita.
- **Puntos.** `point_transactions` es un ledger append-only.
  - Cada suma o canje usa una clave de idempotencia (`earn:`, `redeem:` o `undo:` + requestId que genera el cliente y que se reutiliza al reintentar).
  - Deshacer crea un movimiento `adjust` de signo contrario. Ver `actions/cards/customer.actions.ts` y `SupabaseMembershipRepository.recordPointTransaction`.
  - `memberships` no tiene política de UPDATE, así que los saldos se escriben con el cliente admin después de autorizar con la sesión.
  - Después de mover puntos se refrescan los pases: PATCH a Google y push APNs a Apple.
- **Premios.**
  - El premio base es `points_for_reward` + `reward_description`.
  - Las tarjetas de puntos pueden tener premios extra en `cards.reward_tiers` (jsonb).
  - Usa `rewardTiers()`, `reachableRewards()` y `nextReward()` de `@sellio/domain`; no leas los campos sueltos.
- **Planes.**
  - `plan` (free, basic, elite, enterprise) más una prueba Elite de 20 días (`lib/trial.ts`, `getEffectiveTier`).
  - Los límites y las funciones por tier están en `lib/plans.ts` y en `@sellio/domain`.
  - «Hecho con Sellio» solo aparece en Free (`showsSellioBrand`).
- **Datos legales.** `lib/legal.ts` guarda los datos del comercio legal; los `null` se muestran como «Pendiente».
  - El check-in guarda la prueba de autorización de datos: `customers.data_consent_at` y `data_consent_version`.

## Reglas y trampas

- **Archivos `'use server'`.**
  - Solo pueden exportar funciones async. Una función síncrona compartida va en `src/lib/**`.
  - Tampoco reexportes tipos (`export type { … }`): en desarrollo rompe el módulo con «X is not defined». Importa los tipos desde `lib/`.
- **Migraciones.**
  - Las nuevas van en `packages/db/supabase/migrations/YYYYMMDDHHMMSS_desc.sql`. `packages/db/migrations/` es la carpeta antigua.
  - Escríbelas idempotentes (`if not exists`, `drop constraint if exists`) y nunca edites una ya aplicada.
  - Toda tabla nueva lleva RLS en la misma migración.
  - Recuerda en el PR que hay que aplicarlas en producción.
- **Tipos de la base.** `packages/db/src/types.ts` es lo que importa el código y se mantiene a mano. `pnpm db:types` escribe otro archivo (`types.generated.ts`). Si agregas una columna, actualiza `types.ts` (Row/Insert/Update).
- **Imports.** ESLint fuerza el orden: built-in → externos → `@sellio/*` → relativos. En la web también se cuentan `jsx-a11y` y `@next/next/no-img-element` (este solo da advertencias).
- **Commits.** Conventional Commits con scope (`feat(web): …`, `fix(cards): …`), en español. Nunca menciones «Claude» ni «IA» en commits ni PRs.
- **Ramas.**
  - Sin rebase ni force-push en ramas con PR abierto. Ante un conflicto, haz merge de la base.
  - Un concepto por PR.
- **Identidad visual.**
  - El panel es oscuro (`carbon`, coral `#E8341A`, Syne para títulos) y no se cambia.
  - La landing pública es clara, con fotos reales.
  - Respeta los tokens de `DESIGN.md`.
- **Textos.** En español de Colombia, sin tono de plantilla. Las tarjetas de sellos dicen «sellos», no «puntos».
- **Tests contra Supabase local.** Los `*.local.test.ts` de `packages/db` se saltan si no existen `SELLIO_LOCAL_SUPABASE_URL`, `SELLIO_LOCAL_SERVICE_KEY` y `SELLIO_LOCAL_ANON_KEY`.
- **Variables de entorno.** `.env.example` documenta cada una. `NEXT_PUBLIC_CARDS_URL` define a dónde apunta el QR del póster.
  - Para probar el QR con un celular, ese valor tiene que ser la IP del Mac en la red local, y la app de tarjetas tiene que correr con `-H 0.0.0.0` y `DEV_ALLOWED_ORIGINS=<ip>`.
