# Sellio

# Estándar de Implementación

# Versión 1.0

---

## Historia de Revisiones

| Fecha      | Versión | Descripción                                                 | Autor                       |
| ---------- | ------- | ----------------------------------------------------------- | --------------------------- |
| 03/12/2026 | 1.0     | Creación del documento (referencia [3] del Plan de Calidad) | Alvaro Javier Andrade Ortiz |

---

## Contenido

- [1. Propósito](#1-propósito)
- [2. Alcance y herramientas que lo verifican](#2-alcance-y-herramientas-que-lo-verifican)
- [3. Nomenclatura](#3-nomenclatura)
- [4. Estructura del monorepo y de archivos](#4-estructura-del-monorepo-y-de-archivos)
- [5. Acceso a datos](#5-acceso-a-datos)
- [6. TypeScript y estilo](#6-typescript-y-estilo)
- [7. Seguridad](#7-seguridad)
- [8. Base de datos y migraciones](#8-base-de-datos-y-migraciones)
- [9. Implementación de interfaz](#9-implementación-de-interfaz)
- [10. Pruebas exigidas por el estándar](#10-pruebas-exigidas-por-el-estándar)
- [11. Ramas, commits y pull requests](#11-ramas-commits-y-pull-requests)
- [12. Lista de comprobación para RTF de código](#12-lista-de-comprobación-para-rtf-de-código)

---

## 1. Propósito

Definir las convenciones de implementación de Sellio. Estas convenciones sostienen los atributos de mantenibilidad, comprensibilidad e interoperabilidad del [Plan de Calidad](plan-calidad.md) (punto 4.1), y son la base de las métricas de adecuación del punto 5.4.1 de ese plan. Este documento formaliza y amplía las reglas de `CONTRIBUTING.md`; si ambos difieren, manda este documento y `CONTRIBUTING.md` debe corregirse.

## 2. Alcance y herramientas que lo verifican

Aplica a todo el código TypeScript de `apps/web`, `apps/cards` y `packages/*`.

| Regla                                           | Verificación automática                                | Dónde                 |
| ----------------------------------------------- | ------------------------------------------------------ | --------------------- |
| Formato                                         | Prettier (`pnpm format:check`)                         | lint-staged al commit |
| Lint, orden de imports, `type` imports, a11y    | ESLint (`packages/config/eslint/base.js`, `nextjs.js`) | lint-staged + CI      |
| Tipos                                           | `tsc --noEmit` (`pnpm typecheck`), `strict: true`      | CI                    |
| Pruebas                                         | Vitest (`pnpm test`)                                   | CI                    |
| Mensajes de commit                              | commitlint (`commitlint.config.js`)                    | hook de husky         |
| Variables de entorno                            | `pnpm env:check` (`scripts/check-env.mjs`)             | CI                    |
| Resto de reglas (acceso a datos, UI, seguridad) | Revisión Técnica Formal con la lista del punto 12      | RTF                   |

CI (`.github/workflows/ci.yml`) ejecuta `lint typecheck test build` en cada PR y push a `main`, con Node 24.

## 3. Nomenclatura

| Elemento                       | Convención                                                                             | Ejemplo                                           |
| ------------------------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Archivos `.ts` / `.tsx`        | `kebab-case`                                                                           | `customer-table.tsx`, `safe-next.ts`              |
| Server Actions                 | `<dominio>.actions.ts` (varias) o `<accion>.action.ts` (una)                           | `customer.actions.ts`, `register.action.ts`       |
| Repositorios                   | `<entidad>.repository.ts`                                                              | `membership.repository.ts`                        |
| Pruebas                        | junto al archivo probado, `*.test.ts`; E2E en `tests/e2e/*.spec.ts`                    | `apple-pass.test.ts`                              |
| Componentes React              | `PascalCase`, archivo en kebab-case                                                    | `card-form.tsx` exporta `CardForm`                |
| Funciones                      | `camelCase`, empiezan con verbo                                                        | `calculatePoints`, `notifyAppleWalletPassUpdated` |
| Tipos                          | `PascalCase`, sustantivos; `type` para dominio, `interface` para contratos extensibles | `BuilderState`, `PaymentProvider`                 |
| Booleanos                      | prefijo `is`, `has`, `can`, `should`                                                   | `isCashierPath`, `canRedeem`                      |
| Constantes globales inmutables | `SCREAMING_SNAKE_CASE`                                                                 | `APNS_TIMEOUT_MS`                                 |
| Columnas y tablas SQL          | `snake_case`, tablas en plural                                                         | `point_transactions.created_at`                   |
| Mapeo BD → dominio             | `snake_case` → `camelCase` en el repositorio                                           | `orgRowToEntity`                                  |
| Paquetes internos              | `@sellio/<nombre>`                                                                     | `@sellio/db`, `@sellio/domain`                    |

## 4. Estructura del monorepo y de archivos

```
apps/
├── web/      # Dashboard del comercio, landing, onboarding, admin (Next.js 16)
│   └── src/{app, actions/<dominio>, components/<área>, lib, proxy.ts}
└── cards/    # Tarjeta pública, check-in y web service de Wallet (Next.js 16)
    └── src/{app, components, lib}
packages/
├── config/   # ESLint, Tailwind y tsconfig compartidos
├── db/       # Clientes Supabase, repositorios, wallet (Apple/Google), migraciones
├── domain/   # Lógica pura: puntos, QR, rate limit, organización (sin I/O)
├── emails/   # Plantillas React Email
├── payments/ # Interfaz PaymentProvider + proveedor Wompi
└── ui/       # Componentes compartidos
```

Reglas:

- `packages/domain` no importa nada de red, base de datos ni Next.js: solo funciones puras y tipos.
- Las apps dependen de los packages; los packages nunca importan de `apps/`.
- La protección de rutas vive en `apps/web/src/proxy.ts` (Next.js 16 reemplaza `middleware.ts` por `proxy.ts`).
- Si un componente crece más allá de un archivo, se convierte en directorio con `index.tsx`.

## 5. Acceso a datos

### 5.1 Regla general

1. Las lecturas y escrituras de las entidades del núcleo (`organizations`, `profiles`, `cards`, `customers`, `memberships`) pasan por los repositorios de `packages/db/src/repositories/`.
2. Toda escritura iniciada por un usuario pasa por una Server Action (`apps/web/src/actions/**`, `apps/cards/src/app/**/actions.ts`) o un Route Handler. Ningún componente cliente escribe en la base de datos.
3. En componentes cliente solo se usa el cliente de navegador (`@sellio/db/client`) para autenticación.
4. Cada Server Action valida la entrada y los permisos del usuario (organización y rol) antes de tocar la base de datos.

### 5.2 Excepciones permitidas

Pueden usar el cliente Supabase directamente, dejando un comentario de una línea con el motivo:

| Caso                             | Motivo                                          | Archivos actuales                                                                                                                           |
| -------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Proxy de autenticación           | Corre en cada request; debe ser mínimo          | `apps/web/src/proxy.ts`                                                                                                                     |
| Webhooks de terceros             | Service role, sin sesión de usuario             | `apps/web/src/app/api/webhooks/wompi/route.ts`                                                                                              |
| Web service de Wallet            | Protocolo fijado por Apple/Google, service role | `apps/cards/src/app/api/wallet/**`, `apps/cards/src/lib/apple-pass.ts`                                                                      |
| Consultas agregadas de analítica | Agregaciones y RPC sin entidad de dominio       | `apps/web/src/app/app/(dashboard)/analytics/page.tsx`, `apps/web/src/lib/dashboard/home-data.ts`, `apps/web/src/app/admin/metrics/page.tsx` |

Cualquier otro acceso directo es una desviación que se reporta en la RTF.

### 5.3 Cliente de service role

`packages/db/src/admin.ts` crea un cliente que salta RLS. Solo se importa en Route Handlers, Server Actions con validación explícita de permisos y scripts. Nunca en un archivo con `'use client'`.

## 6. TypeScript y estilo

- `strict: true` siempre. `any` está prohibido salvo justificación en un comentario en la misma línea (ESLint lo marca como advertencia; la RTF lo trata como desviación).
- `import type` para importar solo tipos (`@typescript-eslint/consistent-type-imports`).
- Orden de imports: built-in → externos → `@sellio/*` → relativos, con línea en blanco entre grupos y orden alfabético (`import/order`).
- Variables sin usar: error, salvo prefijo `_`.
- Sin `console.log` en código de producción; solo `console.warn` / `console.error`. Los errores de servidor se reportan a Sentry (`sentry.*.config.ts` en cada app).
- Comentarios: solo cuando el _porqué_ no es evidente (restricción oculta, invariante, workaround). Nada de comentarios que repiten el código.
- Funciones de dominio puras y con nombres explícitos; nada de lógica de negocio dentro de componentes de presentación.

## 7. Seguridad

- Secretos solo en variables de entorno (Vercel y `.env.local`); `.env.example` documenta cada variable sin valores reales. `pnpm env:check` debe pasar.
- `SUPABASE_SERVICE_ROLE_KEY`, `WOMPI_*_SECRET`, `QR_SIGNING_SECRET`, `WALLET_AUTH_SECRET` y certificados de Wallet nunca llegan al cliente (sin prefijo `NEXT_PUBLIC_`).
- Toda redirección construida con input del usuario pasa por `safeNextPath` (`apps/web/src/lib/safe-next.ts`).
- Webhooks: se verifica la firma **antes** de leer o escribir en la base de datos, y el evento se marca como procesado solo cuando toda la transacción terminó (idempotencia en dos fases, ver `docs/retros/M2.md`).
- Endpoints públicos (check-in, wallet, webhooks, auth) tienen rate limiting (`packages/domain/src/rate-limit`).
- Tokens QR firmados con HMAC y con expiración (`packages/domain/src/qr`).
- Las funciones `SECURITY DEFINER` fijan `search_path` (ver migración `20261125000001_lock_definer_functions.sql`).
- Sin SQL concatenado con input del usuario: consultas tipadas o `.rpc()`.

## 8. Base de datos y migraciones

- Carpeta canónica: `packages/db/supabase/migrations/`, nombre `AAAAMMDDNNNNNN_descripcion.sql` (la usa `pnpm db:migrate` → `supabase db push`).
- La carpeta `packages/db/migrations/` es histórica y no se usa; no se agregan migraciones ahí.
- No se edita una migración ya aplicada en algún ambiente: se crea una nueva.
- Toda tabla nueva habilita RLS **en la misma migración** y define al menos una policy (o ninguna si solo se accede con service role, documentándolo).
- Después de cambiar el esquema: `pnpm db:types` y `pnpm --filter @sellio/db verify-rls`.
- Migraciones idempotentes cuando sea posible (`IF NOT EXISTS`).

## 9. Implementación de interfaz

Las reglas visuales completas están en [Pautas de Interfaz de Usuario](pautas-interfaz-usuario.md) y en `DESIGN.md`. A nivel de código:

- En el panel (`/app`) y en `apps/cards` se usan los tokens de Tailwind (`bg-bg`, `bg-surface`, `bg-surface-2`, `text-fg`, `text-muted`, `border-border`), no colores hexadecimales sueltos.
- Las pantallas siempre oscuras (builder, onboarding de tarjeta, 404, error) usan valores fijos (`--cb-*`), no tokens del tema.
- Todo gradiente de una tarjeta se construye con `buildGradientBg` (`apps/web/src/components/cards/card-renderer.tsx`). `card-renderer.tsx` contiene tipos y lógica pura, sin estado React.
- Componentes de shadcn/ui siempre adaptados a la paleta Sellio.
- Las reglas `jsx-a11y` son errores. La única excepción vigente es `card-form.tsx`, donde tres reglas bajan a advertencia hasta migrar sus controles (deuda registrada en el Plan de Calidad).

## 10. Pruebas exigidas por el estándar

- **Siempre:** lógica de dominio (`packages/domain`), seguridad (QR, rate limit, firmas de webhook, redirecciones), parsers y validadores, mapeos de repositorio.
- **Siempre:** cada Route Handler público prueba su respuesta ante configuración faltante y entrada inválida.
- **Regla del test que hubiera atrapado el bug:** todo bug que llega a producción se cierra con la prueba que lo habría detectado.
- Detalle de niveles y casos: [Plan de Verificación y Validación](plan-verificacion-validacion.md).

## 11. Ramas, commits y pull requests

- Ramas: `<tipo>/<ticket>-<descripcion>` (`feat/M2.3-checkin-flow`) o la rama de trabajo personal `features/<nombre>`.
- Commits con Conventional Commits; tipos permitidos: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `perf`, `ci`, `build`, `revert`; encabezado de máximo 100 caracteres.
- PR a `main` con CI en verde; un concepto por PR, idealmente menos de 400 líneas; capturas si cambia la UI.
- Cada commit a `main` debe poder desplegarse.

## 12. Lista de comprobación para RTF de código

| ID     | Criterio                                                                          | Punto    |
| ------ | --------------------------------------------------------------------------------- | -------- |
| IMP-01 | Archivos, funciones, tipos y booleanos siguen la nomenclatura                     | 3        |
| IMP-02 | El archivo está en el paquete correcto; `domain` sin I/O                          | 4        |
| IMP-03 | Entidades del núcleo accedidas vía repositorio (o excepción documentada)          | 5.1, 5.2 |
| IMP-04 | Escrituras solo desde Server Actions o Route Handlers, con validación de permisos | 5.1      |
| IMP-05 | `admin.ts` (service role) no se importa en código cliente                         | 5.3      |
| IMP-06 | Sin `any` injustificado ni `console.log`                                          | 6        |
| IMP-07 | Secretos fuera del cliente; redirecciones con `safeNextPath`                      | 7        |
| IMP-08 | Webhooks verifican firma antes de tocar la BD y son idempotentes                  | 7        |
| IMP-09 | Migración nueva en la carpeta canónica, con RLS en la misma migración             | 8        |
| IMP-10 | Tokens de tema y `buildGradientBg`; sin colores ni gradientes ad hoc              | 9        |
| IMP-11 | Existe prueba para la lógica de dominio o seguridad modificada                    | 10       |
| IMP-12 | Commits y PR cumplen el formato                                                   | 11       |
