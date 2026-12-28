# Sellio iOS

App nativa (SwiftUI, iPhone, iOS 18+) para dueños y administradores de comercios. Habla con la API
`/api/mobile/v1` de `apps/web` usando el token de Supabase (documentada en `docs/api/mobile-v1/`).

## Requisitos

- Xcode 16+ (probado con Xcode 27).
- [XcodeGen](https://github.com/yonaskolb/XcodeGen): `brew install xcodegen`.

El `.xcodeproj` no se versiona: se genera desde `project.yml`.

```sh
cd apps/ios
xcodegen generate
open Sellio.xcodeproj
```

## Configuración

`Config/Debug.xcconfig` y `Config/Release.xcconfig` definen tres valores que pasan al `Info.plist`
y que la app lee con `AppConfig`:

| Clave | Para qué |
| --- | --- |
| `API_BASE_URL` | Raíz de la web (la app agrega `/api/mobile/v1`). También arma el `redirectTo` de recuperar contraseña (`/reset-password`). |
| `SUPABASE_URL` | URL del proyecto de Supabase. |
| `SUPABASE_ANON_KEY` | Llave `anon` pública de Supabase. |

Para usar valores propios sin tocar lo versionado, crea `Config/Debug.local.xcconfig` (ignorado por git;
`Debug.xcconfig` lo incluye con `#include?`):

```
API_BASE_URL = http:/$()/localhost:3000
SUPABASE_URL = http:/$()/127.0.0.1:54321
SUPABASE_ANON_KEY = <anon key de `pnpm exec supabase status` en packages/db>
```

**Ojo con las URLs en xcconfig:** `//` empieza un comentario, así que `https://host` se corta en
`https:`. Escríbelas como `https:/$()/host` (el `$()` vacío separa las dos barras).

### Apuntar al servidor local desde el simulador

1. Levanta Supabase (`cd packages/db && pnpm exec supabase start`) y la web (`pnpm dev` en `apps/web`, puerto 3000).
2. El simulador comparte la red del Mac: `http://localhost:3000` funciona tal cual (el `Info.plist` permite
   HTTP solo para red local con `NSAllowsLocalNetworking`).
3. En un iPhone físico usa la IP del Mac en vez de `localhost`.

## Pruebas

```sh
xcodegen generate
xcodebuild test -scheme Sellio -destination 'platform=iOS Simulator,name=iPhone 17'
```

(Si hay varios simuladores con el mismo nombre y runtimes distintos, elige uno por `id=<UDID>`; mira `xcrun simctl list devices available`.)

Los tests no necesitan servidor: usan un `URLProtocol` falso y los fixtures de
`docs/api/mobile-v1/fixtures`, que `project.yml` copia al bundle de pruebas (no se duplican).

Las pruebas de UI (`SellioUITests`) corren en el mismo esquema. Lanzan la app con `SELLIO_UI_TEST=1` y
`SELLIO_UI_TEST_SCREEN`, que abren pantallas sueltas sin sesión ni servidor (`App/UITestHarness.swift`,
solo en Debug). Para correr solo unas u otras: `-only-testing:SellioTests` o `-only-testing:SellioUITests`.

## Estructura

- `Sellio/App` — punto de entrada y configuración.
- `Sellio/Core/Design` — `Theme` (colores, tipografía, radios) y componentes base.
- `Sellio/Core/API` — `APIClient`, `Endpoint`, `APIError` y `Models` (espejo de los DTO del servidor).
- `Sellio/Core/Auth` — `AuthService` (Supabase) y `SessionStore` (estado de sesión).
- `Sellio/Resources/Fonts` — Syne y Space Grotesk (variables, licencia OFL incluida).

## Fuentes

Son fuentes variables (Google Fonts, OFL). iOS expone cada instancia con un nombre propio:
`Syne-ExtraBold`, `Syne-Bold`, `SpaceGrotesk-Light_Regular`, `SpaceGrotesk-Light_Medium`,
`SpaceGrotesk-Light_Bold` (sí, con `Light_`: es la instancia por defecto de Space Grotesk).
`ThemeTests` verifica que todas se registren.
