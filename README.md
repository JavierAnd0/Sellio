# Sellio

**Tarjetas de sellos y puntos digitales para comercios en Colombia.**

Un comercio crea su tarjeta con su marca. Sus clientes se inscriben escaneando un QR en el mostrador y la guardan en Apple Wallet o Google Wallet, sin instalar nada. En cada visita suman sellos o puntos que después canjean por premios. El comercio atiende desde la caja del panel y ve quién vuelve.

---

## Producto

| App | Para quién | Qué hace |
|---|---|---|
| **Panel** (`apps/web`, app.sellio.co) | El comercio: dueño, admin y cajero | Editor de la tarjeta, caja para sumar y canjear, clientes, analítica, campañas al Wallet, póster QR, planes y pagos. También la landing y las páginas legales. |
| **Tarjetas** (`apps/cards`, s.sellio.co) | El cliente del comercio | Check-in por QR, la tarjeta pública y la descarga de los pases de Apple y Google Wallet. |
| **App iOS** (`apps/ios`) | El comercio | App nativa en SwiftUI que usa la API `/api/mobile/v1` del panel. |

### Qué puede hacer el comercio

- **Tipo de tarjeta: sellos o puntos.** Se escoge al crearla y no se cambia después.
  - **Sellos:** 1 sello por visita y un premio, entre 2 y 20 sellos.
  - **Puntos:** el comercio define cuántos da cada visita. En la caja el cajero puede sumar otra cantidad («Otra»). Además del premio principal puede tener hasta 5 premios más caros (por ejemplo, 100 puntos un café y 150 un desayuno), y el cliente elige cuál canjea.
- **Diseño:** plantillas, paletas, logo e ícono de sello, con una vista previa idéntica a la del Wallet.
- **Caja del panel:** busca por nombre o por los últimos dígitos del teléfono, suma, canjea y deshace dentro de 10 minutos. Tiene atajos de teclado: `/`, `Enter`, flechas y `Esc`.
- **Póster QR:** para imprimir en A4 o carta, o para mostrar a pantalla completa en una tablet del mostrador.
- **Pases de Wallet:** se actualizan solos al sumar o canjear. Las campañas llegan como notificación al pase.
- **Planes:** Free, Basic ($35.000 COP/mes) y Elite ($95.000 COP/mes). Las cuentas nuevas tienen 20 días de prueba Elite sin tarjeta. En la web se paga con Wompi y en iPhone con App Store.
- **Datos personales:** cumple la Ley 1581 de 2012. El cliente autoriza el tratamiento al inscribirse y se guarda la prueba. Las páginas `/terms` y `/privacy` tienen los términos y la política de datos.

## Stack

- **Web:** Next.js 16 (App Router, server actions), React 19, Tailwind CSS 3.4
- **Backend:** Supabase: Postgres con RLS, Auth y Storage
- **Wallet:** Apple Wallet (PassKit, push por APNs) y Google Wallet
- **Pagos:** Wompi (Colombia) y App Store (iOS)
- **iOS:** SwiftUI, iOS 18+, con el proyecto generado por XcodeGen
- **Email:** Resend + React Email
- **Anti-bots:** Cloudflare Turnstile, en el check-in
- **Observabilidad:** Sentry
- **Monorepo:** Turborepo + pnpm
- **CI:** GitHub Actions (web y iOS)

## Estructura del repositorio

```
sellio/
├── apps/
│   ├── web/             # Panel del comercio, landing y API móvil (/api/mobile/v1)
│   ├── cards/           # Check-in por QR, tarjeta pública y pases de Wallet
│   └── ios/             # App nativa para el comercio (SwiftUI)
├── packages/
│   ├── domain/          # Reglas de negocio puras: puntos, premios, planes
│   ├── db/              # Clientes de Supabase, repositorios, migraciones, Wallet
│   ├── wallet-render/   # Diseño del pase compartido por Apple, Google y la vista previa
│   ├── payments/        # Wompi y verificación de App Store
│   ├── emails/          # Plantillas de correo
│   ├── ui/              # Componentes compartidos
│   └── config/          # TS, ESLint y Tailwind compartidos
└── docs/
    ├── adr/             # Decisiones de arquitectura
    ├── api/mobile-v1/   # Contrato de la API para la app iOS
    └── runbooks/        # Setup local, despliegue, incidentes, release iOS
```

## Desarrollo local

**Requisitos:** Node.js 24 (ver `.nvmrc`), pnpm 9+, Docker y Supabase CLI. Para iOS también se necesita Xcode 16+ y XcodeGen.

```bash
pnpm install

# Variables de entorno: .env.example documenta cada una
cp .env.example apps/web/.env.local
cp .env.example apps/cards/.env.local

# Base de datos local (el proyecto de Supabase está en packages/db/supabase)
cd packages/db && supabase start && cd ../..
pnpm db:migrate

# Levantar las apps
pnpm dev
```

El panel queda en `http://localhost:3000` y las tarjetas en `http://localhost:3001`.

Para escanear el QR del póster con un celular en la misma red WiFi:

1. Pon en `NEXT_PUBLIC_CARDS_URL` la IP del Mac (por ejemplo `http://192.168.1.12:3001`).
2. Levanta la app de tarjetas con `next dev -H 0.0.0.0` y `DEV_ALLOWED_ORIGINS=<ip>`.

La app iOS está documentada en [`apps/ios/README.md`](./apps/ios/README.md) y el setup completo en [`docs/runbooks/setup-local.md`](./docs/runbooks/setup-local.md).

### Comandos

```bash
pnpm verify                                   # lint + typecheck + test + build, como CI
pnpm test                                     # todos los tests
pnpm --filter @sellio/web exec vitest run src/lib/trial.test.ts   # un archivo
pnpm test:e2e                                 # Playwright
pnpm db:reset                                 # reinicia la base local
pnpm db:types                                 # tipos generados por Supabase
```

Las migraciones nuevas van en `packages/db/supabase/migrations/` y hay que aplicarlas en producción al publicar.

Las convenciones de código, commits y PRs están en [`CONTRIBUTING.md`](./CONTRIBUTING.md). Las guías de producto y diseño están en [`PRODUCT.md`](./PRODUCT.md) y [`DESIGN.md`](./DESIGN.md).

## Licencia

Propietario. Todos los derechos reservados.
