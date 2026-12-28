# Publicar la app de iOS (TestFlight y App Store)

Lista de lo que haces tú a mano. Orden sugerido: 1 a 4 antes de subir el primer build; 5 a 7 antes de pedir revisión.
La app está lista en el repo: ícono, `PrivacyInfo.xcprivacy`, versión `1.0.0` (build `1`) y `ITSAppUsesNonExemptEncryption = NO`.

## 1. Base de datos y web (antes de desplegar)

- [ ] Aplica las migraciones nuevas en **staging y luego en producción**, antes de desplegar la web:
  - `20261203000001_apple_billing.sql`
  - `20261203000002_subscription_latest_transaction.sql`
  - `20261203000003_allow_account_deletion.sql`: cambia el trigger de inmutabilidad de `point_transactions` para que solo el RPC `delete_organization_for_account` (rol de servicio) pueda purgar. **Prueba el borrado de cuenta en staging primero.**
- [ ] Regenera o verifica los tipos de la base (`packages/db`) y que `pnpm typecheck` siga pasando.
- [ ] Variables de entorno en Vercel (todos los entornos donde corra la web):
  - `SUPABASE_SERVICE_ROLE_KEY`: ahora es obligatoria para el registro web y para la API móvil.
  - Obligatorias hoy (sin ellas `/api/mobile/v1/billing/apple` y `/api/webhooks/apple` responden 500):
    - `APPLE_IAP_BUNDLE_ID` = `co.sellio.app`
    - `APPLE_IAP_APP_APPLE_ID` = Apple ID numérico de la app (obligatorio en Production)
    - `APPLE_IAP_ENVIRONMENT` = `Production` en producción, `Sandbox` en staging
  - Opcional: `APPLE_IAP_ALLOW_SANDBOX_IN_PROD` (por defecto `true` si no está). Con `false`, el servidor de producción rechaza las compras firmadas por Sandbox (ver §3). Debe estar en `true` (o sin definir) mientras haya una versión en App Review.
  - Reservadas, el código todavía no las lee (App Store Server API): `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_PRIVATE_KEY` (contenido del `.p8` con `\n` literales). Puedes cargarlas desde ya.

## 2. Apple Developer y App Store Connect

- [ ] Apple Developer Program activo, en el **mismo equipo** del Pass Type ID de Wallet.
- [ ] App ID `co.sellio.app` (Identifiers). Sin capacidades extra: las compras dentro de la app no requieren una.
- [ ] En App Store Connect, crea la app (nombre Sellio, bundle `co.sellio.app`, idioma español de Colombia) y anota su Apple ID numérico (`APPLE_IAP_APP_APPLE_ID`).
- [ ] Inscríbete en el **App Store Small Business Program** (comisión del 15%).
- [ ] Suscripciones: crea el grupo **"Planes Sellio"** con dos productos, `co.sellio.app.basic.monthly` y `co.sellio.app.elite.monthly` (Elite en el nivel superior del grupo). Mensuales, con nombre y descripción en español.
- [ ] **Precios**: en la web se cobra $35.000 (Basic) y $95.000 (Elite) COP por Wompi. El `Sellio.storekit` local usa 49.900 y 99.900 solo para pruebas (no es de producción). Elige el precio de Apple más cercano a cada valor y decide si absorbes la comisión (subir el precio en la app) o la dejas bajar tu margen. La app muestra siempre `Product.displayPrice`.
- [ ] **Límites y textos de la ficha**: los planes se venden por clientes y funciones. Fuente única: `packages/domain/src/plans/plans.ts` (Gratis 1 tarjeta y 50 clientes; Basic 3 y 500; Elite sin límite). Los primeros 20 días el negocio usa Elite (prueba) con los límites de Gratis; al terminar sigue en Gratis para siempre: la app y el panel nunca se bloquean. Usa los mismos beneficios que la pestaña Plan (`PlanView.features`) y la landing en la descripción de la ficha y de las suscripciones.
- [ ] Llave de **App Store Server API** (Usuarios y acceso → Integraciones → In-App Purchase): descarga el `.p8` (solo se baja una vez), anota Issuer ID y Key ID, y cárgalos en Vercel como `APPLE_IAP_*`.
- [ ] **App Store Server Notifications V2**: en la app → Información de la app, pon `https://app.sellio.co/api/webhooks/apple` en la URL de **producción** y en la de **sandbox** (versión 2). Confirma que `app.sellio.co` es el dominio de producción de la web.
- [ ] Confirma que `API_BASE_URL` de `apps/ios/Config/Release.xcconfig` (`https://app.sellio.co`) es correcto, y completa en `Config/Release.local.xcconfig` (no se versiona) `SUPABASE_URL` y `SUPABASE_ANON_KEY` de **producción**. Con los `REPLACE_WITH_*` la app no arranca.

## 3. Decisión de seguridad que debes confirmar

En producción el servidor acepta transacciones firmadas por **Sandbox** (verifica Production primero y cae a Sandbox), porque App Review y TestFlight compran en Sandbox contra el servidor de producción. Cada uso queda en el log (`[apple-verify] Accepted a Sandbox ...`).

- [ ] **Entiende el riesgo real.** No solo los testers de Sandbox que tú crees: **todo tester de TestFlight compra en Sandbox**, con su Apple Account normal, sin cuenta Sandbox y sin pagar. Con un enlace público o un grupo externo de TestFlight, cualquiera podría registrar un negocio real y activarle Basic o Elite gratis.
- [ ] **TestFlight solo interno o por invitación** (usuarios de App Store Connect o testers que invites por correo). Nunca enlace público.
- [ ] Las suscripciones de Sandbox se renuevan muy rápido y **vencen solas** (unas pocas renovaciones). Para que el plan baje a free cuando vencen, la URL de notificaciones de **sandbox** en App Store Connect debe apuntar al servidor de **producción** (`https://app.sellio.co/api/webhooks/apple`, §2): así llega `EXPIRED`.
- [ ] **Interruptor:** `APPLE_IAP_ALLOW_SANDBOX_IN_PROD=false` en Vercel (producción) apaga el respaldo: una compra de Sandbox en producción responde 422 y su notificación 401. Opcional una vez aprobada la app.
  - Debe volver a `true` (o quitarse) **antes de enviar cada versión a App Review**, o el revisor no podrá comprar y rechazará la app. Y TestFlight deja de poder comprar mientras esté en `false`.
  - Con `false` tampoco llegan los `EXPIRED` de Sandbox: antes de apagarlo, revisa en `subscriptions` las filas `provider = 'apple'` activadas por testers (su `provider_latest_transaction_id` aparece en el log de Sandbox) y bájalas a mano si no van a vencer por webhook.

## 4. Términos y privacidad

- [ ] La app enlaza `/terms` y `/privacy` de `API_BASE_URL` (en Release, `https://app.sellio.co/terms` y `https://app.sellio.co/privacy`), las páginas legales de `apps/web` (App Review lo exige). **Verifica que respondan 200 en producción** y que ya no digan «Pendiente» en los datos del comercio (`lib/legal.ts`).
- [ ] Pon la misma URL de privacidad (`https://app.sellio.co/privacy`) en la ficha de App Store Connect.
- [ ] En "Privacidad de la app" declara lo mismo que `PrivacyInfo.xcprivacy`: correo, nombre, identificador de usuario e historial de compras; todo vinculado al usuario, para funcionalidad de la app, sin rastreo. (La app no usa `UserDefaults` ni otras API de razón requerida, por eso ese manifiesto no declara ninguna.)

## 5. Build y subida

- [ ] **Bloqueante:** crea `apps/ios/Config/Release.local.xcconfig` (no se versiona) con `SUPABASE_URL` (`https:/$()/<project-ref>.supabase.co`) y `SUPABASE_ANON_KEY` de **producción**. Sin eso el archivo compila pero la app muestra un error al abrir; por eso una fase del build en Release falla mientras haya `REPLACE_WITH_*` (se omite solo con `CODE_SIGNING_ALLOWED=NO`).
- [ ] `cd apps/ios && xcodegen generate`, abre `Sellio.xcodeproj`, elige tu equipo en Signing & Capabilities (firma automática).
- [ ] Product → Archive con la configuración Release → Distribute App → App Store Connect.
- [ ] Cada subida nueva necesita un `CURRENT_PROJECT_VERSION` mayor (hoy 1) en `apps/ios/project.yml`.
- [ ] Verificación sin firma (solo local: CI corre los tests, no archiva): `xcodebuild -scheme Sellio -configuration Release -destination 'generic/platform=iOS' archive -archivePath build/Sellio.xcarchive CODE_SIGNING_ALLOWED=NO`.

## 6. Prueba en TestFlight (iPhone real)

En TestFlight la compra va a Sandbox con la Apple Account normal del tester (no cobra ni necesita cuenta Sandbox; las cuentas de App Store Connect → Usuarios y acceso → Sandbox solo hacen falta para builds instalados desde Xcode). Ya en el iPhone:

- [ ] Comprar Basic: el plan cambia en la app y en la web.
- [ ] Subir a Elite (upgrade dentro del grupo).
- [ ] En la web, `/app/settings/billing` dice que el plan se gestiona en App Store.
- [ ] Restaurar compras.
- [ ] Ask to Buy / pendiente, si puedes simularlo: la app muestra el estado pendiente sin activar el plan.
- [ ] La hoja de gestionar suscripción abre y cancelar/cambiar funciona.
- [ ] El precio sale en formato colombiano según el precio de producción que elijas (por ejemplo `$ 35.000`).
- [ ] En un iPhone con Apple Account, **al abrir la app no aparece ninguna petición de Sign in with Apple**.
- [ ] Tras una compra exitosa no quedan transacciones sin finalizar (reabrir la app no vuelve a pedir ni a procesar nada).
- [ ] Borrar una cuenta de prueba (Ajustes → Borrar mi cuenta): funciona y recuerda cancelar la suscripción de Apple.
- [ ] Una cuenta con suscripción Wompi activa no puede comprar por Apple, y al revés.
- [ ] Una cuenta con la prueba vencida abre en **Inicio** (no en Plan), puede editar su tarjeta, y Plan muestra "Gratis" con la barra de clientes y el aviso "Tu prueba de Elite terminó…".

## 7. App Review

- [ ] **Cuenta demo** para el revisor: organización en plan Elite con varias tarjetas y datos (clientes, sellos, analíticas). Correo y contraseña en "Información de inicio de sesión". Sin verificación por correo ni 2FA.
- [ ] **Notas para el revisor** (ejemplo):
  - Sellio es para comercios (dueños y administradores) que crean tarjetas de fidelidad. Los clientes finales no usan esta app.
  - Para probar la compra: iniciar sesión con la cuenta demo, pestaña Plan, elegir un plan y pagar con la cuenta Sandbox de Apple. (Si la cuenta demo ya es Elite, usar una nueva con plan free; el registro es dentro de la app.)
  - Borrar cuenta: Ajustes → Borrar mi cuenta.
  - Términos y privacidad enlazados en el registro y en la pestaña Plan.
- [ ] Texto de la ficha (subtítulo, descripción, palabras clave) y **capturas de 6.9"** (iPhone 17 Pro Max o similar): Inicio, tarjetas, builder, analíticas, plan.
- [ ] Clasificación por edades, categoría (Negocios) y precio de la app (gratis, con compras dentro de la app).

## 8. CI de iOS

- `.github/workflows/ios.yml` usa el Xcode más nuevo instalado en el runner `macos-latest` y un simulador "iPhone N" estándar (el de número más alto). Si el proyecto llega a necesitar un Xcode más nuevo que el del runner, hay que fijarlo (por ejemplo con `maxim-lobanov/setup-xcode`) o esperar a que GitHub actualice la imagen.
