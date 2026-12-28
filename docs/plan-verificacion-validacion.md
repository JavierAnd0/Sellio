# Sellio

# Plan de Verificación y Validación

# Versión 1.0

---

## Historia de Revisiones

| Fecha      | Versión | Descripción                                                                                     | Autor                       |
| ---------- | ------- | ----------------------------------------------------------------------------------------------- | --------------------------- |
| 03/12/2026 | 1.0     | Creación del documento (referencia [4] del Plan de Calidad) con la primera ejecución registrada | Alvaro Javier Andrade Ortiz |

---

## Contenido

- [1. Propósito](#1-propósito)
- [2. Alcance](#2-alcance)
- [3. Niveles de verificación](#3-niveles-de-verificación)
- [4. Ambientes](#4-ambientes)
- [5. Modelo de casos de prueba](#5-modelo-de-casos-de-prueba)
- [6. Verificaciones manuales](#6-verificaciones-manuales)
- [7. Validación con el cliente](#7-validación-con-el-cliente)
- [8. Criterios de entrada y salida](#8-criterios-de-entrada-y-salida)
- [9. Procedimiento de ejecución](#9-procedimiento-de-ejecución)
- [10. Registro de verificación](#10-registro-de-verificación)

---

## 1. Propósito

Identificar y describir los métodos con que se verifica que Sellio está construido de acuerdo con sus requerimientos, estándares y diseño, y con que se valida que, al ejecutarse, resuelve las necesidades del comercio y del cliente final. Es la referencia [4] del [Plan de Calidad](plan-calidad.md) y la fuente de los valores de las métricas 5.4.3, 5.4.4 y 5.4.5 de ese plan.

## 2. Alcance

Cubre las dos aplicaciones (`apps/web`, `apps/cards`) y los paquetes con lógica (`packages/domain`, `packages/db`, `packages/payments`) en el alcance funcional de M2 y de lo construido después:

- Autenticación (email y Google), onboarding y roles (dueño y cajero).
- Tarjetas: CRUD, card builder, póster con QR.
- Clientes, Caja (sumar y canjear puntos), importación CSV.
- Check-in público con QR y consentimiento de privacidad.
- Facturación con Wompi y bloqueo por trial vencido.
- Apple Wallet y Google Wallet, campañas con notificación al Wallet.
- Analytics, NPS e indicadores internos (`/admin/metrics`).

Queda fuera la app iOS nativa del comercio (plan en `docs/superpowers/plans/2026-12-03-ios-app-comercio.md`), que tendrá su propia sección cuando inicie.

## 3. Niveles de verificación

| Nivel                | Herramienta                                                      | Qué verifica                                                                 | Dónde corre                           |
| -------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------- |
| Estático             | ESLint, `tsc --noEmit`, Prettier, commitlint                     | Estándar de Implementación, tipos, accesibilidad (jsx-a11y)                  | lint-staged y CI                      |
| Unitario             | Vitest                                                           | Lógica de dominio, seguridad, mapeos, utilidades de UI                       | CI (`pnpm test`)                      |
| Integración de rutas | Vitest con dobles de Supabase y de entorno                       | Route Handlers y Server Actions: firma, configuración faltante, idempotencia | CI (`pnpm test`)                      |
| Extremo a extremo    | Playwright (`playwright.config.ts`, Chromium)                    | Flujos en navegador sobre `web` (3000) y `cards` (3001)                      | Local (`pnpm test:e2e`); aún no en CI |
| Manual guiada        | Listas de este documento y `docs/staging-hardening-checklist.md` | RLS en staging, sandbox de Wompi, pases en dispositivos reales               | Staging                               |
| Revisión             | RTF con listas IMP, PIU y DOC                                    | Código, interfaz y documentos                                                | Por agenda del Plan de Calidad (6.4)  |

## 4. Ambientes

| Ambiente   | Web                 | Cards                 | Base de datos                 | Uso                          |
| ---------- | ------------------- | --------------------- | ----------------------------- | ---------------------------- |
| Local      | `localhost:3000`    | `localhost:3001`      | Supabase local o `sellio-dev` | Unitarias, E2E, desarrollo   |
| CI         | —                   | —                     | Variables stub                | Estático, unitarias, build   |
| Staging    | `staging.sellio.co` | `s-staging.sellio.co` | `sellio-staging`              | Manual guiada, sandbox Wompi |
| Producción | `app.sellio.co`     | `s.sellio.co`         | `sellio-prod`                 | Validación con cliente       |

## 5. Modelo de casos de prueba

**Automatizado** indica si existe una prueba que corre con `pnpm test` o `pnpm test:e2e`. Esta tabla es el denominador **N** de la métrica de cubrimiento (Plan de Calidad, 5.4.3).

### 5.1 Acceso y autenticación

| ID    | Caso                                                                        | Nivel                 | Automatizado | Prueba                                               |
| ----- | --------------------------------------------------------------------------- | --------------------- | ------------ | ---------------------------------------------------- |
| CP-01 | La página de login muestra el flujo por email                               | E2E                   | Sí           | `tests/e2e/smoke.spec.ts`                            |
| CP-02 | El callback de OAuth rechaza redirecciones abiertas                         | Unitario              | Sí           | `apps/web/src/lib/safe-next.test.ts`                 |
| CP-03 | Un cajero solo entra a Caja y a Clientes de una tarjeta                     | Unitario              | Sí           | `apps/web/src/proxy.test.ts`                         |
| CP-04 | Un comercio con trial vencido y sin suscripción es redirigido a facturación | Unitario              | No           | —                                                    |
| CP-05 | Un usuario no puede leer ni modificar datos de otra organización (RLS)      | Manual (`verify-rls`) | No           | `packages/db/scripts/verify-rls.ts` (no corre en CI) |

### 5.2 Organización y tarjetas

| ID    | Caso                                                                       | Nivel       | Automatizado | Prueba                                                         |
| ----- | -------------------------------------------------------------------------- | ----------- | ------------ | -------------------------------------------------------------- |
| CP-06 | El slug de la organización se deriva bien de nombres con tildes y símbolos | Unitario    | Sí           | `packages/domain/src/domain/organization/organization.test.ts` |
| CP-07 | El repositorio mapea filas de organización a entidades                     | Unitario    | Sí           | `packages/db/src/repositories/organization.repository.test.ts` |
| CP-08 | Crear tarjeta respeta el límite del plan                                   | Integración | No           | —                                                              |
| CP-09 | El builder guarda el diseño y la tarjeta publicada lo muestra              | E2E         | No           | —                                                              |

### 5.3 Check-in, puntos y Caja

| ID    | Caso                                                                                     | Nivel       | Automatizado | Prueba                                                  |
| ----- | ---------------------------------------------------------------------------------------- | ----------- | ------------ | ------------------------------------------------------- |
| CP-10 | El check-in valida nombre y teléfono antes de tocar la BD                                | Integración | Sí           | `apps/cards/src/app/check-in/[orgSlug]/actions.test.ts` |
| CP-11 | Un segundo check-in en menos de 30 minutos se rechaza                                    | Integración | No           | —                                                       |
| CP-12 | Cálculo de puntos, umbral y ciclos de canje                                              | Unitario    | Sí           | `packages/domain/src/points/calculate.test.ts`          |
| CP-13 | Sumar puntos escribe en `point_transactions` y actualiza `memberships.points`            | Integración | No           | —                                                       |
| CP-14 | Canjear en Caja descuenta los puntos de la recompensa                                    | Integración | No           | —                                                       |
| CP-15 | Búsqueda de clientes en Caja (teléfono, nombre sin tildes, email) y estado de recompensa | Unitario    | Sí           | `apps/web/src/components/cards/customer-ui.test.ts`     |
| CP-16 | Token QR: firma, expiración y rechazo de manipulación                                    | Unitario    | Sí           | `packages/domain/src/qr/sign.test.ts`                   |

### 5.4 Pagos

| ID    | Caso                                                                      | Nivel       | Automatizado | Prueba                                              |
| ----- | ------------------------------------------------------------------------- | ----------- | ------------ | --------------------------------------------------- |
| CP-17 | Checkout de Wompi firmado; rechaza planes desconocidos y falta de secreto | Unitario    | Sí           | `packages/payments/src/providers/wompi.test.ts`     |
| CP-18 | El webhook rechaza firmas inválidas antes de tocar la BD                  | Integración | Sí           | `apps/web/src/app/api/webhooks/wompi/route.test.ts` |
| CP-19 | El webhook procesa una transacción aprobada una sola vez                  | Integración | Sí           | `apps/web/src/app/api/webhooks/wompi/route.test.ts` |

### 5.5 Wallet y campañas

| ID    | Caso                                                                                 | Nivel       | Automatizado | Prueba                                                      |
| ----- | ------------------------------------------------------------------------------------ | ----------- | ------------ | ----------------------------------------------------------- |
| CP-20 | El pase de Apple responde 503 (no 500) si faltan certificados o `WALLET_AUTH_SECRET` | Integración | Sí           | `apps/cards/src/app/api/wallet/apple/[slug]/route.test.ts`  |
| CP-21 | El pase de Apple muestra la última campaña con `changeMessage`                       | Unitario    | Sí           | `apps/cards/src/lib/apple-pass.test.ts`                     |
| CP-22 | El push APNs cuenta entregas, recoge tokens inválidos y nunca lanza                  | Unitario    | Sí           | `packages/db/src/apple-wallet.test.ts`                      |
| CP-23 | Google Wallet registra el guardado una sola vez                                      | Integración | Sí           | `apps/cards/src/app/api/wallet/google/[slug]/route.test.ts` |
| CP-24 | El alcance de una campaña cuenta clientes y dispositivos por tarjeta sin duplicar    | Unitario    | Sí           | `packages/db/src/wallet-campaigns.test.ts`                  |

### 5.6 Panel y vistas públicas

| ID    | Caso                                                                  | Nivel    | Automatizado | Prueba                                    |
| ----- | --------------------------------------------------------------------- | -------- | ------------ | ----------------------------------------- |
| CP-25 | "Hoy" del panel usa la zona horaria del comercio (Bogotá por defecto) | Unitario | Sí           | `apps/web/src/lib/dashboard/time.test.ts` |
| CP-26 | La app pública de tarjetas responde en sus rutas                      | E2E      | Sí           | `tests/e2e/smoke.spec.ts`                 |
| CP-27 | La landing muestra la navegación a login y registro                   | E2E      | Sí           | `tests/e2e/smoke.spec.ts`                 |

**Resumen:** 27 casos, 20 automatizados, 7 pendientes (CP-04, CP-05, CP-08, CP-09, CP-11, CP-13, CP-14).

## 6. Verificaciones manuales

Se ejecutan en staging antes de cada auditoría funcional y se registran en el punto 10.

| ID    | Verificación                     | Procedimiento                                                                                                     |
| ----- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| VM-01 | Aislamiento entre organizaciones | `pnpm --filter @sellio/db verify-rls` contra staging + dos cuentas de prueba                                      |
| VM-02 | Cobro completo en sandbox        | Pagar un plan con Wompi sandbox; confirmar `subscriptions`, `invoices`, `payment_events` y correo de confirmación |
| VM-03 | Pase en iPhone                   | Agregar el pase, sumar un punto y confirmar que el pase se actualiza; enviar campaña y confirmar la notificación  |
| VM-04 | Pase en Android                  | Guardar en Google Wallet, sumar un punto, enviar campaña                                                          |
| VM-05 | Uso en el mostrador              | Desde un celular: buscar cliente, sumar y canjear en Caja en menos de 10 segundos                                 |
| VM-06 | Póster QR                        | Imprimir el póster y hacer check-in escaneándolo                                                                  |
| VM-07 | Entorno                          | `SELLIO_ENV=staging pnpm env:check`                                                                               |

## 7. Validación con el cliente

La validación confirma que el producto en producción sirve al comercio real. Corresponde a los criterios de salida de M2 en `PLAN.md`:

| ID     | Criterio                                    | Evidencia esperada                                                         |
| ------ | ------------------------------------------- | -------------------------------------------------------------------------- |
| VAL-01 | 1 comercio real usando Sellio activamente   | Más de 20 check-ins por semana en `/admin/metrics`                         |
| VAL-02 | 1 cobro mensual exitoso vía Wompi           | Fila en `invoices` con estado aprobado en producción                       |
| VAL-03 | 0 bugs críticos en producción por 2 semanas | Sentry sin errores críticos nuevos; issues `quality` + `critical` cerrados |
| VAL-04 | Onboarding que un no técnico puede seguir   | Sesión con el comercio siguiendo `docs/runbooks/onboarding-commerce.md`    |
| VAL-05 | Uptime mayor a 99% en las últimas 2 semanas | Monitoreo de Vercel                                                        |

## 8. Criterios de entrada y salida

**Entrada a verificación de una entrega:** el PR compila, CI está en verde y los cambios de esquema tienen su migración.

**Salida para liberar un milestone:**

- Estático y unitario: 100% en verde.
- Cubrimiento de casos críticos (punto 5) de al menos 80%.
- Desempeño de las pruebas ejecutadas de al menos 90% (Plan de Calidad, 5.4.5).
- Verificaciones manuales VM-01 a VM-07 realizadas en staging.
- Sin issues abiertos con etiquetas `quality` y `critical` o `high`.

## 9. Procedimiento de ejecución

```bash
pnpm verify
```

```bash
pnpm test:e2e
```

```bash
pnpm -r --no-bail exec vitest run --reporter=dot
```

El último comando muestra el total de archivos y pruebas por paquete, que es lo que se copia al registro. Cada ejecución registrada indica fecha, commit, resultados por nivel y los defectos abiertos (como GitHub Issues con etiqueta `quality`).

## 10. Registro de verificación

### Ejecución 1 — 03/12/2026, commit `b0195be` (rama `features/javier`)

| Nivel                           | Resultado                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------- |
| Lint                            | 8 paquetes, sin errores                                                          |
| Typecheck                       | 8 paquetes, sin errores                                                          |
| Unitario e integración (Vitest) | 16 archivos, **89 de 89 pruebas exitosas**                                       |
| E2E (Playwright)                | 3 casos definidos; no ejecutados en esta corrida (requieren levantar ambas apps) |
| Verificaciones manuales         | No registradas                                                                   |
| Validación con el cliente       | Sin evidencia registrada en el repositorio                                       |

Distribución de las 89 pruebas: `@sellio/domain` 26, `@sellio/db` 18, `@sellio/payments` 5, `@sellio/cards` 10, `@sellio/web` 30.

Defectos registrados: ninguno. No existe aún un registro de defectos en GitHub Issues, por lo que no hay línea base para la métrica 5.4.4.
