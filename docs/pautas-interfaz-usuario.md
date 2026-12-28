# Sellio

# Pautas de Interfaz de Usuario

# Versión 1.0

---

## Historia de Revisiones

| Fecha      | Versión | Descripción                                                 | Autor                       |
| ---------- | ------- | ----------------------------------------------------------- | --------------------------- |
| 03/12/2026 | 1.0     | Creación del documento (referencia [5] del Plan de Calidad) | Alvaro Javier Andrade Ortiz |

---

## Contenido

- [1. Propósito](#1-propósito)
- [2. Fuentes de verdad](#2-fuentes-de-verdad)
- [3. Usuarios y contexto de uso](#3-usuarios-y-contexto-de-uso)
- [4. Ámbitos visuales](#4-ámbitos-visuales)
- [5. Color](#5-color)
- [6. Tipografía](#6-tipografía)
- [7. Forma, elevación y composición](#7-forma-elevación-y-composición)
- [8. Componentes](#8-componentes)
- [9. Accesibilidad](#9-accesibilidad)
- [10. Contenido y lenguaje](#10-contenido-y-lenguaje)
- [11. Lista de comprobación](#11-lista-de-comprobación)

---

## 1. Propósito

Establecer las políticas de interfaz de Sellio según sus tipos de usuario, su identidad de marca y su contexto de uso, de forma que toda pantalla nueva o modificada pueda revisarse contra criterios concretos. Es la referencia [5] del [Plan de Calidad](plan-calidad.md) y la base de la métrica 5.4.2.

**La identidad visual de Sellio es la prioridad número 1 del frontend.** Ningún cambio puede perderla.

## 2. Fuentes de verdad

- `DESIGN.md` (raíz): tokens, reglas y componentes del sistema de diseño ("La barra a media luz"). Si este documento y `DESIGN.md` difieren, manda `DESIGN.md` y este documento se corrige.
- `PRODUCT.md` (raíz): usuarios, contexto, principios y terminología.
- Tokens en código: preset de Tailwind en `packages/config/tailwind` y variables `--bg`, `--surface`, `--surface-2`, `--fg`, `--muted`, `--border`, `--cb-*`.

## 3. Usuarios y contexto de uso

| Usuario                          | Dónde                                        | Contexto                                                                   | Consecuencia de diseño                                                       |
| -------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Comercio (dueño o administrador) | `apps/web`, `/app`                           | Celular, dentro del local, con prisa, a una mano, con el cliente esperando | Lo de la caja primero; áreas táctiles amplias; pocas decisiones por pantalla |
| Cajero                           | `/app/caja` y Clientes de una tarjeta        | Mismo mostrador, acceso restringido                                        | Solo ve lo que necesita para sumar y canjear                                 |
| Cliente final                    | `apps/cards` (tarjeta, check-in) y su Wallet | Celular, sin cuenta, sin instalar nada                                     | Cero fricción; la marca del comercio por delante                             |
| Visitante                        | Landing (`apps/web/src/app/page.tsx`)        | Descubre Sellio                                                            | Impacto por escala y fotos reales                                            |
| Fundador                         | `/admin/metrics`                             | Consulta interna                                                           | Datos legibles, sin adornos                                                  |

Principios (de `PRODUCT.md`): lo de la caja va primero; cero fricción para el cliente final; la marca del comercio por delante; números honestos; sin código, sin manual.

## 4. Ámbitos visuales

| Ámbito                    | Rutas                                                                         | Regla                                                                                                                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panel del comercio        | `/app/**`, onboarding                                                         | Identidad oscura cálida con tokens del tema; tiene modo claro, pero toda pantalla se juzga primero en oscuro                                                                                         |
| Pantallas siempre oscuras | Card builder, onboarding de tarjeta, 404, error, vista previa de notificación | Valores fijos (`--cb-*`, muted #88827D), no tokens del tema                                                                                                                                          |
| Tarjeta del cliente       | `apps/cards`, pases de Wallet                                                 | Lleva la marca del comercio (sus colores, logo y plantilla); Sellio queda en segundo plano                                                                                                           |
| Landing pública           | `apps/web/src/app/page.tsx`, `components/landing/*`                           | **Excepción:** clara, con fotos reales y Bricolage Grotesque. Solo el nombre y el logo de Sellio son intocables; no se aplica la paleta oscura. Fotos limpias, sin pases ni pantallas pegados encima |

## 5. Color

- **Una sola luz:** el Coral Sellio (#E8341A) es el único acento. Se reserva para la acción principal de la vista, el ítem activo de la navegación, el foco y el sello de la tarjeta. Hover #D02B13, presionado #C42A12.
- **Carbón cálido:** fondo #0A0A0A, superficie #131110, elevado #1C1814; los neutros tiran a marrón (R ≥ G ≥ B), nunca gris neutro ni azulado.
- **Texto:** crema #F5F0EB; secundario ceniza #88827D (AA sobre las tres superficies). En modo claro, ceniza #6A5E56.
- **Builder:** #0D0B09 y #111009.
- **Semánticos** (error #FF4444, éxito #52D699, aviso #E8B96A, info #4FC3F7): solo para estado, nunca como decoración ni segundo acento.
- Sin resplandores ni sombras coral.

## 6. Tipografía

- **Syne** (700–800, tracking apretado): solo titulares y cifras protagonistas. Nunca en cuerpo, botones ni etiquetas.
- **Space Grotesk**: todo lo demás. Cuerpo 14–15px; inputs de 16px en móvil.
- **Label**: 10–12px, bold, mayúsculas, tracking amplio, en ceniza.
- Las fuentes del builder (Outfit, Playfair, Fraunces, etc.) son solo para las tarjetas del comercio; la interfaz de Sellio no las usa.

## 7. Forma, elevación y composición

- Esquinas: 20px en tarjetas, paneles, botones y navegación; 10px en inputs; 14px en elementos internos medianos; 6px en chips; hasta 28px en modales grandes.
- Profundidad por paso de superficie y borde crema al 7–15%, no por sombras.
- Móvil primero: navegación en panel lateral con velo desenfocado; sidebar fijo desde `md` (768px).
- Columnas de trabajo centradas (`max-w-3xl`); 12px entre tarjetas hermanas, 40px entre secciones.
- Formularios con vista previa: dos columnas desde `md` (contenido + 260px); en móvil la vista previa va justo después del campo que refleja.

## 8. Componentes

| Componente                   | Pauta                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| Botón primario               | Coral, texto blanco bold, 44px de alto en móvil (40px desde `md`), **uno por vista**                    |
| Botón secundario             | Transparente con borde crema al 15%                                                                     |
| Botón fantasma               | Texto ceniza; para acciones de fila (Editar, Eliminar, Cancelar)                                        |
| Deshabilitado                | 50% de opacidad, sin puntero                                                                            |
| Foco                         | Anillo coral al 60%, 2px, separado 2px                                                                  |
| Campo                        | Carbón elevado, borde crema al 15%, 10px de radio; error con borde #FF4444 y mensaje con `role="alert"` |
| Chip                         | Carbón elevado, borde al 10%, texto ceniza 11px, 6px de radio                                           |
| Navegación                   | Ítem activo con fondo coral al 10%, texto e icono coral en bold                                         |
| Vista previa de notificación | Valores fijos sobre #0D0B09, `role="img"` con el texto en `aria-label`                                  |
| shadcn/ui                    | Siempre adaptado a la paleta Sellio; nunca con su estilo por defecto                                    |

## 9. Accesibilidad

- Contraste de texto AA (4.5:1) como mínimo; no bajar la opacidad del texto secundario (`text-muted/60`) en texto que hay que leer.
- Áreas táctiles de al menos 44px en móvil.
- Se usa con luz variable dentro del local: no comunicar solo con color ni con contraste fino.
- Todo control interactivo es alcanzable y operable con teclado; las reglas `jsx-a11y` de ESLint son errores (excepción temporal en `card-form.tsx`).
- Respetar `prefers-reduced-motion`: las animaciones se desactivan o se reducen.
- Imágenes informativas con texto alternativo; decorativas con `alt=""`.

## 10. Contenido y lenguaje

- Español de Colombia, de tú, cercano y directo; sin jerga técnica frente al comercio. Formatos `es-CO` (moneda COP, fechas, zona horaria del comercio).
- Terminología fija: "comercio", "cliente", "tarjeta", "campaña", "teléfonos" (unidad de alcance de una campaña).
- **Números honestos:** se muestran los valores reales aunque sean cero o el envío haya fallado; sin cifras de relleno, testimonios ni logos de clientes inventados.
- Mensajes de error que dicen qué pasó y qué hacer.

## 11. Lista de comprobación

Usada en la métrica 5.4.2 del Plan de Calidad: cada pantalla revisada se evalúa contra los criterios que le aplican; la pantalla cumple si cumple todos.

| ID     | Criterio                                                                             | Punto |
| ------ | ------------------------------------------------------------------------------------ | ----- |
| PIU-01 | Usa el ámbito visual correcto (panel, pantalla fija, tarjeta del comercio o landing) | 4     |
| PIU-02 | Un solo acento coral y como máximo un botón primario por vista                       | 5, 8  |
| PIU-03 | Neutros cálidos con tokens del tema (o valores fijos en pantallas siempre oscuras)   | 5     |
| PIU-04 | Semánticos solo para estado                                                          | 5     |
| PIU-05 | Syne solo en titulares y cifras; sin fuentes del builder en la interfaz              | 6     |
| PIU-06 | Radios, bordes y elevación según el sistema; sin sombras ni resplandores coral       | 7     |
| PIU-07 | Funciona en un celular de 375px; áreas táctiles de 44px; inputs de 16px              | 7, 9  |
| PIU-08 | Contraste AA en todo el texto legible                                                | 9     |
| PIU-09 | Operable con teclado y foco visible                                                  | 9     |
| PIU-10 | Respeta `prefers-reduced-motion`                                                     | 9     |
| PIU-11 | Textos en español de Colombia con la terminología fija                               | 10    |
| PIU-12 | Números honestos: sin datos inventados ni ceros ocultos                              | 10    |
| PIU-13 | En vistas del cliente final, la marca del comercio va por delante                    | 3, 4  |
