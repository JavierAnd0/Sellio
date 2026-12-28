# Sellio

# Estándar de Documentación Técnica

# Versión 1.0

---

## Historia de Revisiones

| Fecha      | Versión | Descripción                                                 | Autor                       |
| ---------- | ------- | ----------------------------------------------------------- | --------------------------- |
| 03/12/2026 | 1.0     | Creación del documento (referencia [2] del Plan de Calidad) | Alvaro Javier Andrade Ortiz |

---

## Contenido

- [1. Propósito](#1-propósito)
- [2. Alcance](#2-alcance)
- [3. Tipos de documento y ubicación](#3-tipos-de-documento-y-ubicación)
- [4. Formato general](#4-formato-general)
- [5. Documentos del sistema de calidad](#5-documentos-del-sistema-de-calidad)
- [6. Documentación técnica: diagramas y modelo de datos](#6-documentación-técnica-diagramas-y-modelo-de-datos)
- [7. Versionado y mantenimiento](#7-versionado-y-mantenimiento)
- [8. Lista de comprobación](#8-lista-de-comprobación)

---

## 1. Propósito

Definir cómo se escribe, dónde se guarda y cómo se mantiene la documentación de Sellio, de forma que cualquier documento pueda revisarse contra criterios objetivos en las revisiones de SQA definidas en el [Plan de Calidad](plan-calidad.md).

## 2. Alcance

Aplica a toda la documentación versionada en el repositorio: documentos del sistema de calidad, decisiones de arquitectura, runbooks, retrospectivas, incidentes, planes de implementación y los documentos de producto y diseño de la raíz del repositorio. No aplica a comentarios dentro del código (ver [Estándar de Implementación](estandar-implementacion.md), punto 6).

## 3. Tipos de documento y ubicación

| Tipo                                      | Ubicación                                     | Plantilla / formato                               |
| ----------------------------------------- | --------------------------------------------- | ------------------------------------------------- |
| Plan de proyecto                          | `PLAN.md` (raíz)                              | Libre, con tickets `MX.Y-ZZ`                      |
| Producto (usuarios, capacidades, límites) | `PRODUCT.md` (raíz)                           | Libre                                             |
| Sistema de diseño                         | `DESIGN.md` (raíz)                            | Front-matter YAML con tokens + secciones en prosa |
| Guía de contribución                      | `CONTRIBUTING.md` (raíz)                      | Libre                                             |
| Documentos del sistema de calidad         | `docs/*.md`                                   | Encabezado de calidad (punto 5)                   |
| Decisiones de arquitectura (ADR)          | `docs/adr/NNNN-titulo.md`                     | `docs/adr/TEMPLATE.md`                            |
| Runbooks operativos                       | `docs/runbooks/*.md`                          | Título + objetivo + pasos                         |
| Retrospectivas por milestone              | `docs/retros/MX.md`                           | Logros, decisiones, criterios de salida           |
| Post-mortems de incidentes                | `docs/incidents/AAAA-MM-DD-titulo.md`         | Línea de tiempo, causa raíz, acciones             |
| Planes de implementación                  | `docs/superpowers/plans/AAAA-MM-DD-titulo.md` | Tareas con casillas `- [ ]`                       |
| Contratos de API                          | `docs/api/*.md`                               | Endpoint, método, request, response, errores      |

Un documento nuevo que no encaje en ningún tipo se discute antes de crearlo; no se crean carpetas nuevas en `docs/` sin actualizar esta tabla.

## 4. Formato general

- **Formato:** Markdown compatible con GitHub Flavored Markdown (tablas, casillas, bloques de código con lenguaje).
- **Idioma:** español de Colombia. Los identificadores de código, comandos y rutas se escriben en `código` y no se traducen.
- **Nombres de archivo:** `kebab-case.md`, sin espacios ni tildes. Excepción: los documentos de la raíz en mayúsculas (`PLAN.md`, `DESIGN.md`, `PRODUCT.md`, `CONTRIBUTING.md`, `README.md`).
- **Títulos:** un solo `#` de nivel 1 por documento (salvo el encabezado de calidad del punto 5). La jerarquía no salta niveles.
- **Enlaces internos:** rutas relativas al documento (`[Plan de Calidad](plan-calidad.md)`), nunca URLs absolutas a GitHub.
- **Referencias a código:** ruta relativa a la raíz del repositorio y, si aplica, línea (`apps/web/src/proxy.ts:42`).
- **Fechas:** `DD/MM/AAAA` en tablas de historial; `AAAA-MM-DD` en nombres de archivo.
- **Formato automático:** `pnpm format` (Prettier) se aplica también a los `.md`; lint-staged lo ejecuta al hacer commit.
- **Secretos:** ningún documento incluye claves, tokens, contraseñas ni datos personales de clientes reales.

## 5. Documentos del sistema de calidad

El Plan de Calidad y sus documentos de referencia ([2]–[5]) llevan este encabezado:

1. Nombre del producto (`# Sellio`), título del documento y `# Versión X.Y`.
2. Tabla **Historia de Revisiones** con columnas Fecha, Versión, Descripción y Autor. La versión del encabezado coincide con la última fila de la tabla.
3. **Contenido**: índice con enlaces a cada sección numerada.
4. Sección **1. Propósito** al comienzo.

Las secciones se numeran (`## 1.`, `### 1.1`, `#### 1.1.1`) para que otros documentos puedan citarlas por número (por ejemplo, "punto 3 del Estándar de Implementación").

## 6. Documentación técnica: diagramas y modelo de datos

- **Diagramas:** se escriben en Mermaid dentro del Markdown (` ```mermaid `), para que vivan versionados junto al texto. Las imágenes exportadas solo se aceptan para capturas de pantalla de UI y se guardan junto al documento que las usa.
- **Modelo de datos:** la fuente de verdad son las migraciones SQL de `packages/db/supabase/migrations/` y los tipos generados con `pnpm db:types`. Un documento que describa tablas debe citar la migración que las crea, no copiar el esquema completo.
- **Decisiones técnicas:** cuando una decisión cumple los criterios de `CONTRIBUTING.md` ("Cuándo crear un ADR"), se documenta en un ADR antes o junto con el PR que la implementa.
- **Contratos externos:** webhooks y endpoints que llaman terceros (Wompi, Apple Wallet, Google Wallet) se documentan en `docs/api/` con el formato de firma o autenticación que esperan.

## 7. Versionado y mantenimiento

- **Versión menor (X.Y → X.Y+1):** correcciones, datos actualizados, nuevas filas en tablas.
- **Versión mayor (X.Y → X+1.0):** cambio de estructura, de alcance o de criterios de aceptación.
- Todo cambio a un documento del sistema de calidad agrega una fila al historial en el mismo commit.
- Los commits de documentación usan el tipo `docs:` de Conventional Commits.
- Si el código cambia algo que un documento afirma (una ruta, un comando, una regla), el mismo PR actualiza el documento. Un documento desactualizado se trata como desviación (Plan de Calidad, punto 3.2.2.4).

## 8. Lista de comprobación

Usada en la actividad "Revisar cada producto" (Plan de Calidad, punto 3.2.2.1):

| ID     | Criterio                                                            | Aplica a           |
| ------ | ------------------------------------------------------------------- | ------------------ |
| DOC-01 | El archivo está en la ubicación que indica el punto 3               | Todos              |
| DOC-02 | Nombre de archivo en `kebab-case.md` (o excepción de la raíz)       | Todos              |
| DOC-03 | Tiene encabezado de calidad completo (punto 5)                      | Sistema de calidad |
| DOC-04 | La versión del encabezado coincide con la última fila del historial | Sistema de calidad |
| DOC-05 | El índice enlaza a todas las secciones numeradas                    | Sistema de calidad |
| DOC-06 | Las rutas y comandos citados existen en el repositorio actual       | Todos              |
| DOC-07 | Enlaces internos relativos y funcionando                            | Todos              |
| DOC-08 | No contiene secretos ni datos personales reales                     | Todos              |
| DOC-09 | Los ADR siguen `docs/adr/TEMPLATE.md` y tienen estado               | ADR                |
| DOC-10 | Los diagramas están en Mermaid (o son capturas de UI)               | Todos              |
