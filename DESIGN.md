---
name: Sellio
description: Tarjetas de puntos digitales para comercios en Colombia.
colors:
  coral-sellio: "#E8341A"
  coral-sellio-deep: "#C42A12"
  coral-sellio-hover: "#D02B13"
  carbon: "#0A0A0A"
  carbon-surface: "#131110"
  carbon-surface-raised: "#1C1814"
  crema: "#F5F0EB"
  ceniza: "#88827D"
  sombra-subtle: "#3A3530"
  builder-bg: "#0D0B09"
  builder-panel: "#111009"
  light-bg: "#F5F0EB"
  light-surface: "#EDE8E1"
  light-surface-raised: "#E3DDD6"
  light-fg: "#0A0A0A"
  light-muted: "#6A5E56"
  error: "#FF4444"
  success: "#52D699"
  warning: "#E8B96A"
  info: "#4FC3F7"
typography:
  display:
    fontFamily: "Syne, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.05em"
  headline:
    fontFamily: "Syne, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Syne, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Space Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Space Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.1em"
rounded:
  sm: "6px"
  input: "10px"
  md: "14px"
  card: "20px"
  sheet: "28px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "20px"
  xl: "28px"
  section: "40px"
components:
  button-primary:
    backgroundColor: "{colors.coral-sellio}"
    textColor: "#FFFFFF"
    typography: "{typography.body}"
    rounded: "{rounded.card}"
    padding: "0 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.coral-sellio-hover}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.crema}"
    rounded: "{rounded.card}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.carbon-surface-raised}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ceniza}"
    rounded: "{rounded.card}"
    padding: "0 12px"
    height: "44px"
  input:
    backgroundColor: "{colors.carbon-surface-raised}"
    textColor: "{colors.crema}"
    rounded: "{rounded.input}"
    padding: "10px 16px"
    height: "44px"
  card:
    backgroundColor: "{colors.carbon-surface}"
    textColor: "{colors.crema}"
    rounded: "{rounded.card}"
    padding: "20px"
  chip:
    backgroundColor: "{colors.carbon-surface-raised}"
    textColor: "{colors.ceniza}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.ceniza}"
    rounded: "{rounded.card}"
    padding: "12px 16px"
  nav-item-active:
    backgroundColor: "rgba(232, 52, 26, 0.10)"
    textColor: "{colors.coral-sellio}"
---

# Sistema de diseño: Sellio

## Visión general

**Idea guía: "La barra a media luz"**

Sellio se ve como un café de noche: un fondo casi negro y cálido, superficies que suben de tono apenas un paso, texto color crema y un solo acento coral que se lleva la mirada a lo que importa. Nada brilla por brillar. La luz es escasa a propósito, para que cuando aparece el coral (la acción principal, la sección activa, el sello de la tarjeta) se lea al instante.

El dashboard es una herramienta de mostrador que se usa en el celular, con prisa y a una mano. La densidad es moderada: bloques claros, áreas táctiles amplias y jerarquía hecha con el peso de Syne y el coral, no con cajas ni sombras. Lo que ve el cliente final lleva la marca del comercio: Sellio se retira a un segundo plano y presta su oscuridad como escenario.

El sistema tiene modo claro (crema cálido en lugar de carbón). La identidad nace en oscuro, y es ahí donde se juzga primero cualquier pantalla nueva.

**Key Characteristics:**
- Fondo carbón cálido, nunca negro azulado ni gris neutro.
- Un único acento: el Coral Sellio, reservado para la acción y el estado activo.
- Titulares en Syne de peso extra (800) con tracking apretado; cuerpo en Space Grotesk.
- Bordes finos color crema a baja opacidad en lugar de sombras.
- Esquinas generosas: 20px en tarjetas, 10px en inputs.

## Colores

Una paleta casi monocroma de carbón cálido y crema, encendida por un solo coral.

### Principal
- **Coral Sellio** (#E8341A): botón principal, ítem activo de la navegación, anillo de foco, el sello en la tarjeta de puntos. Es la única voz de color de la interfaz.
- **Coral Sellio hondo** (#C42A12) y **Coral Sellio hover** (#D02B13): estados presionado y hover del botón principal; también el coral para texto sobre fondos coral pálidos en modo claro.

### Neutros
- **Carbón** (#0A0A0A): fondo de la app (`--bg`) en modo oscuro.
- **Carbón superficie** (#131110): tarjetas y paneles (`--surface`).
- **Carbón elevado** (#1C1814): inputs, chips, hover de botones (`--surface-2`).
- **Crema** (#F5F0EB): texto principal (`--fg`) y, a baja opacidad, todos los bordes (`--border`).
- **Ceniza** (#88827D): texto secundario, metadatos, placeholders (`--muted`). Pasa AA 4.5:1 sobre las tres superficies oscuras.
- **Sombra sutil** (#3A3530): divisores fuertes, elementos deshabilitados (`--subtle`).
- **Fondo del builder** (#0D0B09) y **panel del builder** (#111009): la variante del carbón en el card builder (`--cb-*`), un punto más cálida.
- **Modo claro:** fondo #F5F0EB, superficies #EDE8E1 y #E3DDD6, texto #0A0A0A, ceniza #6A5E56 (AA sobre las tres). Los bordes pasan a negro a baja opacidad.

### Semánticos
- **Error** (#FF4444), **Éxito** (#52D699), **Aviso** (#E8B96A), **Info** (#4FC3F7): solo para estado (validación, resultado de un envío, alertas). Nunca como decoración ni como segundo acento.

### Reglas
**La Regla de una sola luz.** El coral es el único color de acento. Si una pantalla tiene dos cosas en coral que compiten, una de las dos sobra.

**La Regla del carbón cálido.** Los neutros oscuros tiran a marrón (R ≥ G ≥ B). Un gris neutro o azulado rompe la atmósfera.

**La Regla de las pantallas fijas.** Las pantallas que siempre son oscuras (builder, onboarding de tarjeta, 404, error, vista previa de notificación) usan valores fijos (#88827D para muted), no los tokens del tema, para no quedar con texto oscuro sobre fondo oscuro en modo claro.

## Tipografía

**Display Font:** Syne (con ui-sans-serif, system-ui)
**Body Font:** Space Grotesk (con ui-sans-serif, system-ui)

**Character:** Syne a 800 es la voz de la marca: ancha, gruesa y un poco excéntrica, con tracking apretado. Space Grotesk es el contrapunto técnico y legible para todo lo demás.

### Jerarquía
- **Display** (800, 44–48px, line-height 1, tracking −0.05em): cifras protagonistas del dashboard (total de clientes, puntos).
- **Headline** (800, 30–36px, tracking −0.025em): título de cada página (h1).
- **Title** (700–800, 20–32px, tracking −0.025em): secciones destacadas y paneles (por ejemplo, "Revisa antes de enviar").
- **Body** (400–500, 14–15px, line-height 1.5): texto de interfaz, mensajes y descripciones. En móvil los inputs suben a 16px para evitar el zoom de iOS.
- **Label** (700, 10–12px, tracking 0.1–0.15em, MAYÚSCULAS): encabezados de sección ("Borradores", "Enviadas"), etiquetas de campo y grupos de la navegación.

### Reglas
**La Regla de Syne con peso.** Syne solo aparece en 700–800 y en titulares o cifras. Nunca en cuerpo de texto, botones ni etiquetas.

**La Regla de las fuentes del comercio.** Las demás fuentes cargadas (Outfit, Playfair, Fraunces y el resto) existen solo para que el comercio diseñe su tarjeta en el builder. La interfaz de Sellio nunca las usa.

## Composición

El dashboard es móvil primero. En pantallas pequeñas la navegación es un panel lateral que se abre sobre un velo `bg/80` con desenfoque. Desde `md` (768px) el sidebar queda fijo a la izquierda. El contenido de las páginas de trabajo se centra en una columna (`max-w-3xl` en formularios y listas) con un ritmo vertical de 12px entre tarjetas hermanas y 40px entre secciones. Las tarjetas usan 20px de padding interno (28px en paneles grandes desde `md`). Los formularios con vista previa pasan a dos columnas en `md` (contenido + 260px de vista previa). En móvil, la vista previa va inmediatamente después del campo que refleja.

## Elevación y profundidad

El sistema es plano y tonal. La profundidad sale de subir un paso de superficie (carbón → superficie → elevado) y de un borde crema a 7–15% de opacidad, no de sombras. Las sombras existentes son mínimas (`shadow-sm` en la navegación activa) y no comunican jerarquía.

### Reglas
**La Regla del borde antes que la sombra.** Para separar algo, primero sube un paso de superficie; si no basta, añade un borde crema al 10%. Las sombras de color (resplandor coral) no forman parte del sistema.

## Formas

Esquinas generosas y amables, siempre redondeadas y nunca en punta. Las tarjetas, los paneles, los botones y los ítems de navegación llevan 20px (`rounded-xl`, que el preset de Sellio redefine a 1.25rem); los inputs 10px, los elementos internos medianos 14px (`rounded-lg`) y los chips 6px. Las hojas y modales grandes llegan a 28px. Los avatares, puntos de estado e insignias son píldoras completas. Los bordes son de un pixel, color crema a baja opacidad (al 8% por defecto, del 10 al 15% en inputs y tarjetas).

## Componentes

Firmes y cálidos: esquinas generosas, bordes finos color crema, casi sin sombras y coral solo en la acción principal.

### Botones
- **Shape:** esquinas generosas (20px, `rounded-xl`).
- **Primary:** fondo Coral Sellio, texto blanco en bold (700), 44px de alto en móvil y 40px desde `md`, 20px de padding horizontal. Uno por vista.
- **Hover / Focus:** el hover oscurece el fondo a #D02B13, sin elevación ni resplandor. El foco es un anillo coral al 60% de 2px, separado 2px del fondo.
- **Secondary:** transparente con borde crema al 15%, texto crema en semibold. En hover, fondo carbón elevado y borde al 30%.
- **Ghost:** texto ceniza en medium; en hover, el texto pasa a crema y el fondo a carbón elevado. Se usa para acciones de fila (Editar, Eliminar, Cancelar).
- **Disabled:** 50% de opacidad, sin puntero.

### Chips
- **Style:** fondo carbón elevado, borde crema al 10%, texto ceniza de 11px en semibold, esquinas de 6px. Indican a qué tarjeta o grupo pertenece algo.

### Tarjetas y contenedores
- **Corner Style:** 20px.
- **Background:** carbón superficie sobre el fondo carbón.
- **Shadow Strategy:** ninguna (ver Elevation & Depth).
- **Border:** crema al 10%. Los estados vacíos usan un borde discontinuo al 15%.
- **Internal Padding:** 20px (28px en paneles grandes desde `md`).

### Campos
- **Style:** fondo carbón elevado, borde crema al 15%, esquinas de 10px, padding de 10×16px, texto de 16px en móvil y 14px desde `md`, placeholder en ceniza.
- **Focus:** el borde pasa a coral al 60% con un anillo coral al 30% de 2px.
- **Error:** borde rojo (#FF4444) y mensaje en rojo debajo, con `role="alert"`.
- **Labels:** estilo Label (12px, bold, mayúsculas, tracking amplio, en ceniza).

### Navegación
- **Style:** ítems de 15px con 12×16px de padding y esquinas de 20px. En reposo van en ceniza, medium; en hover, crema sobre carbón elevado. El ítem activo lleva fondo coral al 10%, texto e icono coral en bold, y el icono relleno. Los grupos se titulan con un Label de 10px en ceniza.
- **Mobile:** panel lateral que se superpone sobre un velo con desenfoque.

### Vista previa de notificación
Una pantalla de bloqueo simulada que muestra exactamente lo que recibirá el cliente: un degradado radial coral sobre #0D0B09 con valores fijos (no sigue el tema), una burbuja de notificación translúcida, y el nombre del comercio y el mensaje. Es la promesa de honestidad del producto hecha componente. Lleva `role="img"` con el texto en su `aria-label`.

## Qué hacer y qué no

### Sí:
- **Do** juzga cada pantalla nueva primero en oscuro, sobre carbón (#0A0A0A) con superficies #131110 y #1C1814.
- **Do** reserva el Coral Sellio (#E8341A) para una acción principal por vista, el estado activo y el foco.
- **Do** usa los tokens del tema (`bg`, `fg`, `surface`, `surface-2`, `border`, `muted`) en las pantallas que cambian de tema, y valores fijos en las que siempre son oscuras.
- **Do** separa con un borde crema al 10% y un paso de superficie, no con sombras.
- **Do** mantén áreas táctiles de al menos 44px en móvil y el texto secundario en ceniza (#88827D), que ya pasa AA.

### No:
- **Don't** pierdas la identidad oscura y cálida de Sellio en ningún cambio de frontend: es la prioridad número 1.
- **Don't** uses estilos genéricos de shadcn sin adaptarlos a la paleta Sellio.
- **Don't** añadas resplandores ni sombras coral a los botones.
- **Don't** pongas el muted por debajo de AA (por ejemplo, `text-muted/60`) en texto que hay que leer.
- **Don't** uses Syne en cuerpo de texto ni las fuentes del builder en la interfaz de Sellio.
- **Don't** introduzcas un segundo color de acento; los semánticos son solo para estado.
