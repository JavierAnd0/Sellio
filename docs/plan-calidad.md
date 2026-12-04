# Sellio

# Plan de Calidad

# Versión 2.0

---

## Historia de Revisiones

| Fecha      | Versión | Descripción                                                                                                                                                                                                              | Autor                       |
| ---------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| 20/05/2026 | 1.0     | Creación del documento                                                                                                                                                                                                   | Alvaro Javier Andrade Ortiz |
| 03/12/2026 | 2.0     | Actualización al estado del repositorio: alcance (Wallet, Caja, cajeros, campañas, analytics), rutas reales, documentos de referencia [2]–[5] creados, primera medición de métricas (5.5), agenda y riesgos actualizados | Alvaro Javier Andrade Ortiz |

---

## Contenido

- [1. Propósito](#1-propósito)
- [2. Referencias](#2-referencias)
- [3. Gestión](#3-gestión)
  - [3.1 Organización](#31-organización)
  - [3.2 Actividades](#32-actividades)
  - [3.3 Responsables](#33-responsables)
- [4. Atributos de Calidad](#4-atributos-de-calidad)
  - [4.1 Requerimientos de Calidad del Producto a Construir](#41-requerimientos-de-calidad-del-producto-a-construir)
  - [4.2 Documentación](#42-documentación)
- [5. Estándares, prácticas, convenciones y métricas](#5-estándares-prácticas-convenciones-y-métricas)
  - [5.1 Estándar de documentación](#51-estándar-de-documentación)
  - [5.2 Estándar de Implementación](#52-estándar-de-implementación)
  - [5.3 Estándar de verificación y prácticas](#53-estándar-de-verificación-y-prácticas)
  - [5.4 Métricas a Utilizar](#54-métricas-a-utilizar)
  - [5.5 Estado de las métricas](#55-estado-de-las-métricas)
- [6. Revisiones y auditorías](#6-revisiones-y-auditorías)
- [7. Verificación](#7-verificación)
- [8. Reporte de problemas y acciones correctivas](#8-reporte-de-problemas-y-acciones-correctivas)
- [9. Herramientas, técnicas y metodologías](#9-herramientas-técnicas-y-metodologías)
- [10. Gestión de riesgos](#10-gestión-de-riesgos)
- [11. Política de Calidad](#11-política-de-calidad)

---

## 1. Propósito

El objetivo de este plan es definir la calidad del software deseado para **Sellio** y describir cómo valorarla, estableciendo pautas y actividades que deben desarrollarse para garantizarla. Para cada actividad se identifican los atributos de calidad relevantes, los métodos de evaluación y sus responsables.

Además, este plan brinda elementos de apoyo a la gestión del proyecto para verificar la adecuación al proceso y así detectar desvíos que puedan resultar en acciones correctivas en etapas tempranas.

**Sellio** es una plataforma de fidelización para comercios pequeños en Colombia. El comercio diseña su tarjeta de puntos, sus clientes la reciben por QR o link y la guardan en Apple Wallet o Google Wallet sin instalar nada, y el comercio suma y canjea puntos desde el celular en la caja. Está construida con Turborepo + pnpm, Next.js 16 (App Router) + React 19, Supabase (Postgres, Auth, RLS), Tailwind CSS + shadcn/ui, Wompi, Resend y Sentry, desplegada en Vercel.

Este plan cubre el desarrollo de **M2 — First Dollar** y lo construido después sobre esa base: autenticación y roles (dueño y cajero), card builder, clientes y Caja, check-in público, facturación con Wompi, pases de Wallet con campañas, analytics, NPS e importación de clientes. La app iOS nativa del comercio (en planificación) y las etapas de mantenimiento post-lanzamiento no están contempladas en esta versión; sin embargo, sí se toman consideraciones sobre el futuro del producto en los atributos de mantenibilidad.

---

## 2. Referencias

```
[1] ANSI/IEEE Std 730.1-1989, IEEE Standard for Software Quality Assurance Plans.
[2] Estándar de Documentación Técnica — docs/estandar-documentacion-tecnica.md
[3] Estándar de Implementación — docs/estandar-implementacion.md
[4] Plan de Verificación y Validación — docs/plan-verificacion-validacion.md
[5] Pautas de Interfaz de Usuario — docs/pautas-interfaz-usuario.md
[6] Plan de Proyecto — PLAN.md (roadmap M1–M4 y criterios de salida)
[7] Sistema de diseño — DESIGN.md
[8] Definición de producto — PRODUCT.md
[9] Guía de contribución — CONTRIBUTING.md
[10] Retrospectiva de M2 — docs/retros/M2.md
[11] Checklist de endurecimiento de staging — docs/staging-hardening-checklist.md
```

Enlaces: [[2]](estandar-documentacion-tecnica.md) · [[3]](estandar-implementacion.md) · [[4]](plan-verificacion-validacion.md) · [[5]](pautas-interfaz-usuario.md) · [[6]](../PLAN.md) · [[7]](../DESIGN.md) · [[8]](../PRODUCT.md) · [[9]](../CONTRIBUTING.md) · [[10]](retros/M2.md) · [[11]](staging-hardening-checklist.md)

---

## 3. Gestión

La gestión del proyecto está a cargo de **Alvaro Javier Andrade Ortiz**, quien actúa simultáneamente como Administrador del Proyecto y Responsable de SQA. Se controla que las actividades se ajusten al plan y se minimizan las desviaciones mediante revisiones al cierre de cada entrega.

Al ser una sola persona quien desarrolla y revisa, la independencia de la revisión se compensa con controles automáticos (CI, lint, pruebas) y con listas de comprobación objetivas en cada revisión ([2] punto 8, [3] punto 12, [5] punto 11).

### 3.1 Organización

#### 3.1.1 Líneas de Trabajo

Las siguientes líneas de trabajo acompañan todo el ciclo de vida del proyecto:

- **Gestión de Proyecto**

  Provee la planificación del proyecto, incluidos los objetivos y la interacción entre los milestones: M1 (Validate), M2 (First Dollar), M3 (First Ten) y M4 (First Hundred). Realiza estimaciones, mediciones y analiza la factibilidad. Su regla central (`PLAN.md`): no se avanza de milestone sin cumplir el criterio de salida.

- **Gestión de la Configuración y Control de Cambios**

  Identifica y gestiona los elementos bajo configuración: repositorio Git con Turborepo, ramas y PRs, versiones de paquetes (`pnpm-lock.yaml`), migraciones de base de datos y variables de entorno por ambiente. Debe asegurar que no existan inconsistencias, por ejemplo entre `apps/*` y `packages/*`, entre el esquema y los tipos generados, o entre las variables de CI y las de Vercel.

Además, la línea de trabajo sobre la que está este plan es la **Gestión de Calidad**, que realiza y controla la calidad del proceso y del sistema en desarrollo, asegurando el cumplimiento de las propiedades de calidad identificadas en este plan.

Las líneas de trabajo del ciclo de vida natural del proyecto son:

- **Análisis de Requerimientos**

  Establece qué debe hacer el sistema y su alcance, a partir de la validación con comercios (M1) y del feedback del primer cliente. Sus productos son `PLAN.md` (tickets `MX.Y-ZZ`), `PRODUCT.md` y los planes de implementación.

- **Diseño**

  Define la arquitectura a partir de los requerimientos: monorepo con dos apps y paquetes compartidos, modelo de datos en Supabase con RLS, abstracción de pagos, web service de Wallet y sistema de diseño (`DESIGN.md`). Las decisiones costosas de revertir se registran como ADR.

- **Implementación**

  Implementa los módulos que forman el sistema: `apps/web` (dashboard del comercio, landing, onboarding, admin), `apps/cards` (tarjeta pública, check-in, web service de Wallet), `packages/db` (clientes Supabase, repositorios, Wallet), `packages/domain` (lógica pura), `packages/payments` (Wompi), `packages/emails` y `packages/ui`. Efectúa además la verificación unitaria de lo que construye.

- **Verificación**

  Verifica la integración de los componentes y que los requerimientos del alcance estén implementados. Identifica, comunica y asegura que los defectos se corrijan antes de liberar cada entrega.

#### 3.1.2 Responsables de las líneas de trabajo

| Línea de Trabajo                                 | Responsable                 |
| ------------------------------------------------ | --------------------------- |
| Gestión de Proyecto                              | Alvaro Javier Andrade Ortiz |
| Gestión de la Configuración y Control de Cambios | Alvaro Javier Andrade Ortiz |
| Análisis de Requerimientos                       | Alvaro Javier Andrade Ortiz |
| Diseño                                           | Alvaro Javier Andrade Ortiz |
| Implementación                                   | Alvaro Javier Andrade Ortiz |
| Verificación (SQA)                               | Alvaro Javier Andrade Ortiz |

### 3.2 Actividades

#### 3.2.1 Ciclo de vida del software cubierto por el Plan

Productos que estarán bajo revisiones de calidad:

**Gestión del Proyecto**

- `PLAN.md` — Plan de Proyecto
- `docs/retros/MX.md` — Retrospectivas por milestone
- `docs/adr/*` — Registro de decisiones
- Informe de situación al cierre de cada entrega (sección 5.5 de este plan)

**Configuración y Control de Cambios**

- `turbo.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`
- `.github/workflows/ci.yml`, `commitlint.config.js`, configuración de husky y lint-staged
- `.env.example` y `scripts/check-env.mjs`
- Migraciones en `packages/db/supabase/migrations/`

**Requerimientos y Análisis**

- `PLAN.md` (tickets y criterios de salida)
- `PRODUCT.md` (usuarios, capacidades, límites y terminología)
- Planes de implementación en `docs/superpowers/plans/`

**Diseño**

- `DESIGN.md` — Sistema de diseño
- ADR 0001 y 0002 — Decisiones fundacionales y post-MVP
- Modelo de datos (migraciones + `packages/db/src/types.ts`)
- Arquitectura del card builder (`card-renderer.tsx`, `card-form.tsx`, `BuilderState`)

**Implementación**

- [3] Estándar de Implementación
- Código fuente: con prioridad `card-form.tsx`, `card-renderer.tsx`, Server Actions (`apps/web/src/actions/**`), `apps/web/src/proxy.ts`, webhook de Wompi, web service de Wallet y repositorios de `packages/db`
- Runbooks de `docs/runbooks/`

**Verificación**

- [4] Plan de Verificación y Validación (con el Modelo de Casos de Prueba y el Registro de Verificación)
- Pruebas unitarias e integración (`*.test.ts`) y E2E (`tests/e2e/*.spec.ts`)
- `docs/staging-hardening-checklist.md` y `docs/runbooks/security-checklist.md`

#### 3.2.2 Actividades de Calidad a Realizarse

Las tareas reflejan las evaluaciones a realizar, los estándares, los productos a revisar, los procedimientos de elaboración y los procedimientos para informar los defectos a sus responsables y darles seguimiento hasta su corrección.

Las actividades son:

1. Revisar cada producto
2. Revisar el ajuste al proceso
3. Realizar Revisión Técnica Formal (RTF)
4. Asegurar que las desviaciones son documentadas

**3.2.2.1 Revisar cada producto**

Se revisan los productos definidos como clave en 3.2.1 contra los estándares [2], [3] y [5], usando sus listas de comprobación.

Antes de cada revisión se verifica que no queden correcciones sin resolver de revisiones anteriores; si las hay, se incluyen en la revisión. Las desviaciones se identifican, documentan y siguen hasta verificar su corrección.

Como salida se obtiene el Informe de Revisión de SQA, registrado como GitHub Issue con etiqueta `quality` (sección 8).

**3.2.2.2 Revisar el ajuste al proceso**

Se verifica que las actividades definidas en el proceso se hayan cumplido: tickets de `PLAN.md` cerrados con su evidencia, PRs con CI en verde, migraciones con RLS, ADR para decisiones que lo requieren y retrospectiva al cierre del milestone.

La información se toma de `PLAN.md`, del historial de Git y PRs, y de [4]. Antes de comenzar se verifica en los informes previos que las desviaciones fueron corregidas.

**3.2.2.3 Realizar Revisión Técnica Formal (RTF)**

La RTF busca errores en la función, la lógica o la implementación de un producto, verifica que satisface sus especificaciones y que se ajusta a los estándares. Se reserva para productos de especial importancia por su riesgo:

- `card-form.tsx` (2.662 líneas) y `card-renderer.tsx` (1.422 líneas): núcleo del builder.
- `apps/web/src/proxy.ts`: autenticación, roles y bloqueo por trial.
- Server Actions de puntos, Caja y campañas.
- Webhook de Wompi y `packages/payments`.
- Web service de Wallet (`apps/cards/src/app/api/wallet/**`) y push APNs (`packages/db/src/apple-wallet.ts`).
- Toda migración que cree tablas o funciones `SECURITY DEFINER`.

La RTF dura como máximo dos horas, se prepara con la lista IMP de [3] (y PIU de [5] si hay UI) y su resultado se registra en un informe de RTF (GitHub Issue `quality`).

**3.2.2.4 Asegurar que las desviaciones son documentadas**

Las desviaciones encontradas en actividades y productos se documentan como GitHub Issues con etiqueta `quality` y su prioridad (`critical`, `high`, `medium`, `low`). Se verifica que el responsable actualice los planes y documentos afectados cuando la desviación lo requiera (un documento desactualizado es en sí una desviación, [2] punto 7).

#### 3.2.3 Relaciones entre las actividades de SQA y la planificación

| Actividad                                        | Momento                       | Estado al 03/12/2026                |
| ------------------------------------------------ | ----------------------------- | ----------------------------------- |
| Elaboración del Plan de Calidad                  | M2, semana 1                  | Hecho (v1.0, 20/05/2026)            |
| Creación de los documentos de referencia [2]–[5] | Antes de la primera RTF       | Hecho (03/12/2026)                  |
| Evaluar y ajustar el Plan de SQA                 | Al cierre de cada entrega     | Hecho (v2.0)                        |
| Primera medición de métricas                     | Con [4] creado                | Hecho (sección 5.5)                 |
| Evaluar la calidad de los entregables            | Por entrega                   | Pendiente: sin informes registrados |
| Revisar el ajuste al proceso                     | Al cierre de cada entrega     | Pendiente                           |
| Revisión Técnica Formal (RTF)                    | Módulos de 3.2.2.3            | Pendiente: ninguna registrada       |
| Auditoría funcional de M2                        | Antes de declarar M2 cumplido | Pendiente                           |
| Informe final de calidad de M2                   | Al cerrar M2                  | Pendiente                           |

### 3.3 Responsables

El responsable de los controles de calidad es **Alvaro Javier Andrade Ortiz**, como Responsable de SQA.

Tras cada revisión se registra el informe con las acciones correctivas y se planifica la verificación de su cumplimiento. Los responsables de cada producto por línea de trabajo están definidos en 3.1.2 y 3.2.1.

---

## 4. Atributos de Calidad

### 4.1 Requerimientos de Calidad del Producto a Construir

Los requerimientos de calidad se expresan como atributos del software con incidencia en la calidad en uso. Cada atributo debe cumplir las normas y regulaciones que le apliquen (en particular, tratamiento de datos personales de los clientes finales).

---

**Funcionalidad**

**Adecuación a las necesidades.**
El producto debe satisfacer las necesidades del comercio (crear su tarjeta, sumar y canjear puntos en la caja, ver quién vuelve, enviar campañas) y del cliente final (registrarse con el QR, ver sus puntos, guardar la tarjeta en su Wallet), con los límites de cada plan (Basic, Elite, Enterprise).

**Interoperabilidad.**
El sistema interopera con **Supabase** (datos y autenticación, incluido Google OAuth), **Wompi** (checkout firmado y webhooks), **Apple Wallet** (pases `.pkpass`, web service de registro y push APNs), **Google Wallet** (pases y mensajes), **Resend** (correo), **Sentry** (errores) y **Vercel** (hosting). Debe respetar los protocolos que cada proveedor define, en especial la verificación de firmas de Wompi y el web service de Apple.

**Seguridad.**
Cada comercio solo accede a sus datos (RLS en todas las tablas con datos de usuario), el cajero solo a Caja y Clientes, los secretos nunca llegan al cliente, las redirecciones se validan y los endpoints públicos tienen límite de intentos ([3] punto 7).

---

**Confiabilidad**

**Tolerancia a faltas.**
El sistema debe responder de forma aceptable ante fallas: el webhook de Wompi no procesa dos veces un pago y no pierde reintentos; las rutas de Wallet responden 503 claro (no 500) si falta configuración; el push APNs nunca rompe la acción que lo dispara; el check-in limita reintentos.

**Disponibilidad.**
La tarjeta pública y el check-in (`apps/cards`) son el punto de contacto con el cliente final y deben estar disponibles siempre que el local esté abierto. Meta de M2: uptime mayor a 99%.

---

**Usabilidad**

El producto tiene usuarios con contextos muy distintos ([5] punto 3): el comercio y el cajero en el mostrador desde el celular, y el cliente final sin cuenta ni app.

- **Comprensible** — interfaz sin jerga técnica, en español de Colombia, con la identidad visual de Sellio como prioridad número 1 ([5]).
- **Aprendible** — el comercio crea y publica su tarjeta sin ayuda; meta de onboarding de menos de 1 hora sin intervención del fundador.
- **Operable** — lo de la caja (buscar cliente, sumar, canjear) sale rápido, a una mano, con áreas táctiles de 44px y contraste AA.

---

**Mantenibilidad**

Fundamental, porque el producto debe evolucionar hacia M3 y M4 (más comercios, app iOS del comercio) sin reescribirse.

- **Analizable** — código comprensible al retomarlo después de una pausa.
- **Modificable** — agregar apps o paquetes sin afectar los existentes.
- **Estable** — sin efectos inesperados después de un cambio; en especial, cambios en `card-renderer.tsx` no deben romper `CardFromDesign`, el builder ni los pases.
- **Verificable** — cada módulo puede probarse de forma aislada.
- **Evolucionabilidad** — nuevos tipos de tarjeta y canales sin reescribir el builder.

Se presta especial atención a `card-form.tsx`, que pasó de ~2.100 líneas (mayo) a 2.662, y a la duplicación de acceso a datos fuera de los repositorios (5.5).

### 4.2 Documentación

#### 4.2.1 Documentación mínima requerida

**4.2.1.1 Especificación de requerimientos del software**

Está repartida entre `PLAN.md` (tickets y criterios de salida por milestone) y `PRODUCT.md` (usuarios, capacidades, límites y terminología). Debe ser:

- Completa: externamente respecto al alcance de cada milestone, e internamente sin elementos sin especificar.
- Consistente: sin contradicciones entre `PLAN.md`, `PRODUCT.md` y lo implementado.
- No ambigua: términos del dominio definidos en la terminología de `PRODUCT.md`.
- Verificable: cada requerimiento crítico tiene al menos un caso en el Modelo de Casos de Prueba de [4].

**4.2.1.2 Descripción del diseño del software**

ADR 0001 y 0002, `PLAN.md` parte II (arquitectura), `DESIGN.md` y las migraciones. El diseño debe corresponder a los requerimientos (todo elemento contribuye a uno y todo requerimiento está contemplado en al menos un elemento) y ser consistente con la calidad del producto.

**4.2.1.3 Plan de Verificación & Validación**

[4] identifica los métodos para verificar que los requerimientos están en el diseño y el diseño en el código, y para validar que el código ejecutado responde a los requerimientos (flujos críticos y criterios de salida de M2).

**4.2.1.4 Reportes de Verificación & Validación**

Se registran en el punto 10 de [4] (Registro de Verificación), uno por ejecución, con fecha y commit.

**4.2.1.5 Plan de Gestión de Configuración**

Definido por `CONTRIBUTING.md`, los puntos 8 y 11 de [3] y `docs/runbooks/deployment.md`: ramas, Conventional Commits, PR con CI, migraciones en la carpeta canónica y variables de entorno por ambiente.

#### 4.2.2 Otros documentos

**4.2.2.1 Plan de Proyecto** — `PLAN.md`: visión, mercado, milestones con criterios de salida, arquitectura, plan de ejecución, operación y riesgos.

**4.2.2.2 Plan de Desarrollo** — los sprints y tickets de `PLAN.md` y los planes de implementación en `docs/superpowers/plans/`.

**4.2.2.3 Pautas de Interfaz de Usuario** — [5], derivado de `DESIGN.md` y `PRODUCT.md`.

---

## 5. Estándares, prácticas, convenciones y métricas

### 5.1 Estándar de documentación

Definido en [2]: Markdown en el repositorio, ubicación por tipo de documento, encabezado con versión e historial para los documentos del sistema de calidad, diagramas en Mermaid y modelo de datos tomado de las migraciones.

### 5.2 Estándar de Implementación

Definido en [3]. Sus puntos principales son:

- Nomenclatura (punto 3): archivos en kebab-case, funciones con verbo, booleanos con prefijo, `snake_case` en SQL.
- Estructura (punto 4): `packages/domain` sin I/O; los packages no importan de las apps.
- Acceso a datos (punto 5): entidades del núcleo por repositorios de `packages/db`; escrituras solo en Server Actions o Route Handlers; excepciones documentadas (proxy, webhooks, Wallet, analítica agregada).
- TypeScript (punto 6): `strict`, sin `any` ni `console.log`.
- Seguridad (punto 7) y migraciones (punto 8).
- Interfaz (punto 9): tokens del tema y `buildGradientBg` para todo gradiente de tarjeta.

### 5.3 Estándar de verificación y prácticas

Definido en [4]. Niveles: estático (ESLint, TypeScript, Prettier, commitlint), unitario e integración de rutas (Vitest), extremo a extremo (Playwright), verificación manual guiada en staging y RTF. CI ejecuta lint, typecheck, test y build en cada PR a `main`.

### 5.4 Métricas a Utilizar

Las métricas miden el cumplimiento de los atributos de calidad del punto 4.

#### 5.4.1 Métricas de Adecuación al Estándar de Implementación

Se evalúan en las RTF y, cuando es posible, de forma automática. Se espera un cumplimiento del cien por ciento; de lo contrario se solicitan acciones correctivas.

**Métrica de Adecuación a la Nomenclatura**

Sea **N** la cantidad total de identificadores definidos en el sistema (archivos, funciones, componentes, tipos) y **C** la cantidad que cumple el punto 3 de [3].

> **Porcentaje de Adecuación a la Nomenclatura = (C / N) × 100**

**Métrica de Adecuación a las Convenciones de Acceso a Datos**

Sea **N** la cantidad de archivos de `apps/` que acceden a Supabase y **C** la cantidad que lo hace solo a través de los repositorios de `packages/db` o que está en la lista de excepciones del punto 5.2 de [3].

> **Porcentaje de Adecuación a las Convenciones de Acceso a Datos = (C / N) × 100**

**Métrica de Adecuación a la Identidad Visual**

Sea **N** la cantidad de componentes que renderizan tarjetas o pantallas del panel y **C** la cantidad que usa tokens del tema (o valores fijos donde corresponde) y construye gradientes de tarjeta solo con `buildGradientBg`.

> **Porcentaje de Adecuación a la Identidad Visual = (C / N) × 100**

#### 5.4.2 Métrica de Adecuación a Pautas de Interfaz de Usuario

Sea **N** la cantidad de pantallas revisadas y **C** la cantidad que cumple todos los criterios aplicables de la lista PIU ([5] punto 11).

> **Porcentaje de Adecuación a Pautas de Interfaz = (C / N) × 100**

Se espera el cien por ciento; de lo contrario se solicitan acciones correctivas.

#### 5.4.3 Métrica del Cubrimiento de las Pruebas

Sea **N** la cantidad de casos del Modelo de Casos de Prueba de [4] (punto 5) y **C** la cantidad de casos con prueba automatizada.

> **Porcentaje de Cubrimiento de las Pruebas = (C / N) × 100**

#### 5.4.4 Métrica del Desempeño de las Pruebas contra Versión Anterior

Sea **N** la cantidad de defectos registrados (issues `quality`) en la entrega X y **C** la cantidad de esos defectos corregidos en la entrega X+1.

> **Porcentaje del Desempeño contra Versión Anterior = (C / N) × 100**

#### 5.4.5 Métrica del Desempeño de las Pruebas en Versión Actual

Sea **N** la cantidad total de pruebas ejecutadas y **C** la cantidad con resultado exitoso.

> **Porcentaje del Desempeño de las Pruebas en Versión Actual = (C / N) × 100**

### 5.5 Estado de las métricas

**Medición del 03/12/2026**, commit `b0195be`, rama `features/javier`. Las mediciones de código se hicieron con búsquedas sobre los 202 archivos `.ts`/`.tsx` de `apps/*/src` y `packages/*/src`; son aproximadas y deben confirmarse en la primera RTF.

| Métrica                                           | Valor                                                 | Meta                  | Estado    |
| ------------------------------------------------- | ----------------------------------------------------- | --------------------- | --------- |
| 5.4.1 Nomenclatura — nombres de archivo           | 202 / 202 = **100%**                                  | 100%                  | Cumple    |
| 5.4.1 Nomenclatura — funciones, tipos y booleanos | Sin medir: ESLint no tiene regla de naming            | 100%                  | Sin medir |
| 5.4.1 Acceso a datos                              | 25 / 37 = **68%**                                     | 100%                  | No cumple |
| 5.4.1 Identidad visual                            | Sin medir; hallazgos preliminares abajo               | 100%                  | Sin medir |
| 5.4.2 Pautas de interfaz                          | Sin medir: ninguna pantalla revisada con la lista PIU | 100%                  | Sin medir |
| 5.4.3 Cubrimiento de pruebas                      | 20 / 27 = **74%**                                     | 80% (flujos críticos) | No cumple |
| 5.4.4 Desempeño contra versión anterior           | Sin línea base: no hay defectos registrados           | 100%                  | Sin medir |
| 5.4.5 Desempeño en versión actual                 | 89 / 89 = **100%** (unitario e integración)           | 90%                   | Cumple    |
| Estático (lint y typecheck, 8 paquetes)           | Sin errores                                           | Sin errores           | Cumple    |

**Detalle de hallazgos:**

- **Acceso a datos.** De 37 archivos que acceden a Supabase, 16 lo hacen solo por repositorios y 9 son excepciones permitidas. Los 12 restantes combinan repositorios con consultas directas o consultan directo sin excepción: `settings/team/page.tsx`, `campaigns/page.tsx`, `register.action.ts`, `nps.actions.ts`, `card.actions.ts`, `customer.actions.ts`, `campaign.actions.ts`, `team.actions.ts`, `onboarding.actions.ts` (en `apps/web`) y `check-in/[orgSlug]/actions.ts`, `check-in/[orgSlug]/page.tsx`, `[slug]/page.tsx` (en `apps/cards`). Ningún componente cliente escribe en la base de datos.
- **TypeScript.** 14 usos de `any` y 4 `console.log` (todos en el webhook de Wompi), fuera de pruebas.
- **Identidad visual.** `card-preview-mini.tsx` y `flippable-card.tsx` construyen gradientes propios en vez de `buildGradientBg`; deben revisarse en RTF.
- **Accesibilidad.** `card-form.tsx` tiene tres reglas `jsx-a11y` rebajadas a advertencia.
- **Pruebas.** Sin automatizar: bloqueo por trial (CP-04), RLS (CP-05), límite de tarjetas por plan (CP-08), builder E2E (CP-09), límite de check-in (CP-11), persistencia de puntos (CP-13) y canje (CP-14). Playwright no corre en CI.
- **Configuración.** Existen dos carpetas de migraciones: `packages/db/supabase/migrations/` (19 archivos, la que se aplica) y `packages/db/migrations/` (10 archivos, histórica); `CONTRIBUTING.md` todavía apunta a la segunda y menciona archivos `_down.sql` que no existen.
- **Desviaciones del plan de proyecto.** OTP por SMS (M2.3-05) y Realtime (M2.3-06) no se implementaron y no hay ADR que lo decida. Los pases de Wallet y las campañas, planeados para M3/M4 en `PLAN.md`, se adelantaron sin ADR.

---

## 6. Revisiones y auditorías

### 6.1 Objetivo

Definir las revisiones y auditorías técnicas y de gestión que se realizan y cómo se llevan a cabo.

### 6.2 Revisiones

La salida de cada revisión es un Informe de Revisión (GitHub Issue `quality`).

**Revisión de requerimientos** — que lo construido cumple los tickets y criterios de `PLAN.md` y las capacidades de `PRODUCT.md`.

**Revisión de diseño crítico** — consistencia del diseño (arquitectura, modelo de datos, ADR) con los requerimientos.

**Revisión del Plan de V&V** — consistencia y completitud de [4]; que todo flujo crítico nuevo agregue su caso a la matriz.

**Revisiones de gestión** — al cierre de cada entrega, que las actividades de este plan se ejecutaron (tabla 3.2.3).

**Revisión de la gestión de configuración** — ramas, commits, carpeta de migraciones, variables de entorno en CI y Vercel.

**Revisión del código mediante RTF** — cumplimiento de [3] en los módulos de 3.2.2.3, con la lista IMP.

**Revisión de interfaz mediante RTF** — cumplimiento de [5] con la lista PIU, empezando por Caja, Clientes, inicio del dashboard y check-in.

**Revisión del cubrimiento de pruebas** — métrica 5.4.3 sobre la matriz de [4].

**Revisión del desempeño de las pruebas** — métricas 5.4.4 y 5.4.5 sobre el registro de [4].

**Revisión Post Mortem** — al cerrar M2, con recomendaciones para M3 (se integra en `docs/retros/M2.md`).

### 6.3 Auditorías

**Auditoría funcional**

Previa a declarar M2 cumplido: verifica que los requerimientos están implementados y que hay evidencia de los criterios de salida (VAL-01 a VAL-05 de [4]):

- 1 comercio real usando Sellio activamente (más de 20 check-ins por semana).
- 1 cobro mensual exitoso vía Wompi.
- 0 bugs críticos en producción por 2 semanas consecutivas.
- Onboarding documentado que un no técnico pueda seguir.
- Uptime mayor a 99% en las últimas 2 semanas.

**Auditorías internas al proceso**

Consistencia entre código y diseño, entre implementación y requerimientos, y entre requerimientos y casos de prueba.

### 6.4 Agenda

| Entrega   | Actividad                  | Producto                                                              | Estado al 03/12/2026                                 |
| --------- | -------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------- |
| M2.1–M2.2 | Revisión de producto       | Auth, onboarding, cards, clientes                                     | Desarrollado; sin informe de revisión                |
| M2.3      | RTF                        | Check-in, puntos, Caja (`customer.actions.ts`, `check-in/actions.ts`) | Pendiente                                            |
| M2.3      | Revisión de requerimientos | OTP y Realtime (M2.3-05/06)                                           | Pendiente: no implementados, falta ADR               |
| M2.4      | RTF                        | `packages/payments`, webhook de Wompi                                 | Pendiente (pruebas CP-17 a CP-19 existentes)         |
| M2.4      | Revisión de configuración  | Variables Wompi y Wallet en CI y Vercel                               | Hecho en CI (`ci.yml`); Vercel sin revisar           |
| M2.5      | Revisión de producto       | Runbook de onboarding, `/admin/metrics`, ADR 0002, retro M2           | Productos existen; sin informe de revisión           |
| Post-M2   | RTF                        | Web service de Wallet, push APNs, campañas                            | Pendiente                                            |
| Post-M2   | RTF de interfaz            | Caja, Clientes, inicio del dashboard (lista PIU)                      | Pendiente                                            |
| Post-M2   | RTF                        | `card-form.tsx` y `card-renderer.tsx`                                 | Pendiente                                            |
| Cierre M2 | Auditoría funcional        | Sistema completo + VAL-01 a VAL-05                                    | Pendiente: sin evidencia de cliente pagando          |
| Cierre M2 | Revisión Post Mortem       | `docs/retros/M2.md`                                                   | Retro técnica hecha (24/05/2026); falta actualizarla |

---

## 7. Verificación

La verificación se hace según [4]. Los flujos críticos que deben estar verificados antes de cerrar M2 son:

1. **Acceso** — login (email y Google), callback seguro, roles dueño/cajero, bloqueo por trial (CP-01 a CP-05).
2. **Creación de tarjeta** — setup, builder, publicación, límite del plan (CP-06 a CP-09).
3. **Check-in del cliente** — validación, consentimiento y límite de 30 minutos (CP-10, CP-11).
4. **Puntos y Caja** — sumar, canjear, buscar cliente, QR firmado (CP-12 a CP-16).
5. **Cobro Wompi** — checkout firmado, webhook idempotente (CP-17 a CP-19).
6. **Wallet y campañas** — pase de Apple y Google, push, alcance (CP-20 a CP-24).

Más las verificaciones manuales VM-01 a VM-07 en staging.

---

## 8. Reporte de problemas y acciones correctivas

Cada informe de revisión, RTF o hallazgo se registra como **GitHub Issue** con etiqueta `quality` y prioridad (`critical`, `high`, `medium`, `low`). El issue describe la desviación, el criterio incumplido (por ejemplo, `IMP-03`) y la acción correctiva.

El issue permanece abierto hasta verificar la corrección; se cierra con referencia al commit o PR correctivo. Si el defecto llegó a producción, el cierre exige la prueba que lo habría detectado ([3] punto 10). Los issues `quality` son la fuente de la métrica 5.4.4.

**Acciones correctivas derivadas de la medición del 03/12/2026:**

| ID    | Acción                                                                                              | Métrica o atributo    | Prioridad |
| ----- | --------------------------------------------------------------------------------------------------- | --------------------- | --------- |
| AC-01 | Crear las etiquetas `quality` y de prioridad en GitHub y registrar como issues los hallazgos de 5.5 | 5.4.4                 | Alta      |
| AC-02 | Automatizar CP-04, CP-08, CP-11, CP-13 y CP-14 (pruebas de integración)                             | 5.4.3                 | Alta      |
| AC-03 | Ejecutar `verify-rls` contra staging (VM-01) y registrar el resultado                               | Seguridad             | Alta      |
| AC-04 | Llevar los 12 archivos fuera del estándar a repositorios o documentar su excepción                  | 5.4.1                 | Media     |
| AC-05 | Agregar Playwright a CI y un E2E del builder (CP-09)                                                | 5.4.3                 | Media     |
| AC-06 | Reemplazar los 4 `console.log` del webhook y revisar los 14 `any`                                   | 5.4.1                 | Media     |
| AC-07 | Agregar la regla `@typescript-eslint/naming-convention` para medir nomenclatura                     | 5.4.1                 | Baja      |
| AC-08 | Retirar `packages/db/migrations/` y actualizar `CONTRIBUTING.md`                                    | Configuración         | Baja      |
| AC-09 | Escribir ADR sobre OTP/Realtime y sobre el adelanto de Wallet y campañas                            | Proceso               | Media     |
| AC-10 | RTF de `card-form.tsx`: plan de partición y migración de controles a primitivas accesibles          | Mantenibilidad, 5.4.2 | Media     |
| AC-11 | Primera revisión PIU de Caja, Clientes, inicio del dashboard y check-in                             | 5.4.2                 | Media     |

---

## 9. Herramientas, técnicas y metodologías

| Herramienta                                  | Propósito                                                             |
| -------------------------------------------- | --------------------------------------------------------------------- |
| **GitHub Issues** (etiqueta `quality`)       | Registro y seguimiento de desviaciones y acciones correctivas         |
| **GitHub Pull Requests**                     | Revisión de cambios antes de merge a `main`                           |
| **GitHub Actions** (`ci.yml`)                | Lint, typecheck, test y build en cada PR, con Node 24                 |
| **ESLint** (con `jsx-a11y`, `import/order`)  | Estándar de implementación y accesibilidad                            |
| **TypeScript** (`strict`)                    | Verificación estática de tipos                                        |
| **Prettier, husky, lint-staged, commitlint** | Formato y mensajes de commit al hacer commit                          |
| **Vitest**                                   | Pruebas unitarias y de integración de rutas                           |
| **Playwright**                               | Pruebas E2E en Chromium                                               |
| **`pnpm env:check`**                         | Validación de variables de entorno                                    |
| **`verify-rls`** (`packages/db/scripts`)     | Verificación de políticas RLS                                         |
| **Supabase Dashboard**                       | Auditoría de datos, RLS y logs                                        |
| **Sentry**                                   | Errores en producción (`web` y `cards`)                               |
| **Vercel** (previews y Analytics)            | Verificación en ambiente controlado y disponibilidad                  |
| **Listas de comprobación**                   | DOC ([2]), IMP ([3]), PIU ([5]) y VM ([4]) como apoyo a cada revisión |

---

## 10. Gestión de riesgos

Los riesgos del proyecto y su mitigación general están en `PLAN.md`. Los riesgos de calidad vigentes son:

| Riesgo                                                                                     | Impacto | Estrategia de mitigación                                                           |
| ------------------------------------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------- |
| Fuga de datos entre comercios por una policy RLS incorrecta                                | Crítico | VM-01 antes de cada liberación (AC-03); RLS en la misma migración ([3] punto 8)    |
| Webhook de Wompi procesa dos veces o pierde un pago                                        | Crítico | Idempotencia en dos fases ya implementada y probada (CP-18, CP-19); RTF del módulo |
| Cobros o límites del plan sin prueba automatizada (trial, límite de tarjetas)              | Alto    | AC-02                                                                              |
| Regresión visual o funcional al tocar `card-form.tsx` (2.662 líneas) o `card-renderer.tsx` | Alto    | RTF con lista IMP y PIU; sin E2E del builder hasta AC-05                           |
| Pérdida de la identidad visual en cambios de frontend                                      | Alto    | Lista PIU en cada PR de UI; `DESIGN.md` como fuente de verdad                      |
| Wallet sin credenciales reales ni logo definitivo (PNG provisional de 1×1)                 | Medio   | VM-03 y VM-04 cuando existan credenciales; no prometer push real antes             |
| Acceso a datos disperso fuera de repositorios                                              | Medio   | AC-04                                                                              |
| Sin registro de defectos: no se puede medir la mejora entre versiones                      | Medio   | AC-01                                                                              |
| Alcance adelantado (Wallet, campañas) antes de cumplir la salida de M2                     | Medio   | AC-09; regla de oro de `PLAN.md`                                                   |
| Revisión sin independencia (una sola persona)                                              | Medio   | Controles automáticos y listas de comprobación objetivas                           |

---

## 11. Política de Calidad

Consideraremos que el producto está en un nivel aceptable de calidad si se cumple el cien por ciento de los atributos de calidad del punto 4.

Usaremos las métricas del punto 5 para medir esos atributos, tener una noción general de la calidad del producto y solicitar las acciones correctivas necesarias. El proceso se lleva a cabo con las revisiones y auditorías del punto 6, según la agenda de 6.4.

**Criterio de aceptación de calidad para cerrar M2.** El sistema puede declararse listo cuando:

- Las métricas de 5.4.1 alcanzan el 100%.
- La métrica 5.4.3 alcanza al menos el 80% de los casos críticos de [4].
- La métrica 5.4.5 alcanza al menos el 90%.
- No hay issues abiertos con etiqueta `quality` y prioridad `critical` o `high`.
- La auditoría funcional de M2 (6.3) se supera con evidencia de VAL-01 a VAL-05.

**Dictamen al 03/12/2026:** el producto **aún no alcanza** el nivel aceptable. Cumplen el análisis estático, la nomenclatura de archivos y el desempeño de las pruebas (100%). No cumplen el acceso a datos (68%) ni el cubrimiento de pruebas (74%), y quedan sin medir la identidad visual, las pautas de interfaz y el desempeño contra la versión anterior. Las acciones AC-01 a AC-11 (sección 8) son el camino para alcanzarlo, empezando por AC-01, AC-02 y AC-03.
