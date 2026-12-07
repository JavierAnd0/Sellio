// Catálogo del builder: datos puros, sin React ni íconos, para que lo use
// tanto el cliente web (card-renderer re-exporta todo) como la API móvil.

export type Tier = 'free' | 'basic' | 'elite' | 'enterprise';
export type TemplateId = 'classic' | 'bold' | 'split' | 'luxury' | 'stamp' | 'minimal' | 'custom'
  | 'night' | 'gold' | 'glass' | 'marble' | 'neon' | 'paper' | 'carbon' | 'canvas';
export type SpecialEffectId = 'none' | 'foil' | 'emboss' | 'glow';
export type GradientStyleId = 'diagonal' | 'flat' | 'radial' | 'sweep' | 'bottom';
export const GRADIENT_STYLES: Array<{ id: GradientStyleId; label: string }> = [
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'flat',     label: 'Plano'    },
  { id: 'radial',   label: 'Radial'   },
  { id: 'sweep',    label: 'Barrido'  },
  { id: 'bottom',   label: 'Inferior' },
];
export type PointsStyleId = 'number' | 'bar' | 'stamps' | 'stars';
export type StampShapeId = 'square' | 'circle' | 'pill' | 'diamond' | 'hexagon';
export interface Palette { id: string; primary: string; dark: string; bg: string; name: string }
export interface CustomGradient { id: string; primary: string; bg: string; name: string }
export interface FontOption { id: string; display: string; body: string; name: string; tier: Tier }

export const TIER_ORDER: Record<Tier, number> = { free: 0, basic: 1, elite: 2, enterprise: 3 };
export const canUse = (tier: Tier, required: string) =>
  TIER_ORDER[tier] >= TIER_ORDER[required as Tier];

export const BASE_PALETTES: Palette[] = [
  { id: 'coral',   primary: '#E8341A', dark: '#0E0604', bg: 'linear-gradient(135deg,#1A0806 0%,#3A1006 55%,#E8341A 100%)', name: 'Coral' },
  { id: 'indigo',  primary: '#5B3FE8', dark: '#060412', bg: 'linear-gradient(135deg,#09061A 0%,#1A0D4A 55%,#5B3FE8 100%)', name: 'Índigo' },
  { id: 'emerald', primary: '#1A8C5B', dark: '#020C06', bg: 'linear-gradient(135deg,#021208 0%,#083220 55%,#1A8C5B 100%)', name: 'Esmeralda' },
  { id: 'amber',   primary: '#C17D3C', dark: '#080602', bg: 'linear-gradient(135deg,#100B04 0%,#2E1E08 55%,#C17D3C 100%)', name: 'Ámbar' },
  { id: 'violet',  primary: '#9B3FE8', dark: '#060310', bg: 'linear-gradient(135deg,#0A0618 0%,#22084A 55%,#9B3FE8 100%)', name: 'Violeta' },
  { id: 'teal',    primary: '#00A8A0', dark: '#020C0C', bg: 'linear-gradient(135deg,#021010 0%,#083030 55%,#00A8A0 100%)', name: 'Teal' },
];

export const SPECIAL_EFFECTS: Array<{ id: SpecialEffectId; label: string }> = [
  { id: 'none',   label: 'Ninguno' },
  { id: 'foil',   label: 'Foil'    },
  { id: 'emboss', label: 'Emboss'  },
  { id: 'glow',   label: 'Glow'    },
];

/**
 * Apple Wallet y Google Wallet pintan el texto del pase con la letra del sistema
 * y no dejan elegir otra. La tarjeta usa la misma, así lo que se diseña es lo que
 * ve el cliente. La tipografía de marca va dentro del logo, que es una imagen.
 */
export const WALLET_FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Helvetica, Arial, sans-serif";

/** Catálogo antiguo de fuentes: ya no se elige; se conserva para leer diseños guardados. */
export const FONTS: FontOption[] = [
  { id: 'syne',       display: 'Syne',              body: 'Space Grotesk',    name: 'Syne + Space Grotesk',       tier: 'free'  },
  { id: 'outfit',     display: 'Outfit',             body: 'Nunito',           name: 'Outfit + Nunito',             tier: 'free'  },
  { id: 'raleway',    display: 'Raleway',            body: 'Lato',             name: 'Raleway + Lato',             tier: 'free'  },
  { id: 'montserrat', display: 'Montserrat',         body: 'Inter',            name: 'Montserrat + Inter',         tier: 'basic' },
  { id: 'poppins',    display: 'Poppins',            body: 'Nunito',           name: 'Poppins + Nunito',           tier: 'basic' },
  { id: 'playfair',   display: 'Playfair Display',  body: 'DM Sans',          name: 'Playfair + DM Sans',         tier: 'basic' },
  { id: 'cormorant',  display: 'Cormorant Garamond', body: 'Lato',            name: 'Cormorant + Lato',           tier: 'basic' },
  { id: 'cabinet',    display: 'Plus Jakarta Sans',   body: 'Space Grotesk',   name: 'Jakarta + Grotesk',          tier: 'basic' },
  { id: 'bebas',      display: 'Bebas Neue',         body: 'Inter',           name: 'Bebas Neue + Inter',         tier: 'basic' },
  { id: 'fraunces',   display: 'Fraunces',           body: 'DM Sans',          name: 'Fraunces + DM Sans',         tier: 'elite' },
  { id: 'josefin',    display: 'Josefin Sans',       body: 'Source Serif 4',  name: 'Josefin + Source Serif',     tier: 'elite' },
  { id: 'cinzel',     display: 'Cinzel',             body: 'Lato',             name: 'Cinzel + Lato',              tier: 'elite' },
  { id: 'mono',       display: 'Space Grotesk',      body: 'Space Grotesk',   name: 'Monoespaciado',              tier: 'elite' },
];

export const TEMPLATES: Array<{ id: TemplateId; name: string; tier: Tier }> = [
  { id: 'classic', name: 'Classic',       tier: 'free'  },
  { id: 'bold',    name: 'Bold',          tier: 'basic' },
  { id: 'split',   name: 'Split',         tier: 'basic' },
  { id: 'luxury',  name: 'Luxury',        tier: 'elite' },
  { id: 'stamp',   name: 'Stamp',         tier: 'basic' },
  { id: 'minimal', name: 'Minimal',       tier: 'basic' },
  { id: 'night',   name: 'Night',         tier: 'basic' },
  { id: 'gold',    name: 'Gold',          tier: 'basic' },
  { id: 'glass',   name: 'Glass',         tier: 'elite' },
  { id: 'marble',  name: 'Marble',        tier: 'elite' },
  { id: 'neon',    name: 'Neon',          tier: 'basic' },
  { id: 'paper',   name: 'Paper',         tier: 'basic' },
  { id: 'carbon',  name: 'Carbon',        tier: 'elite' },
  { id: 'custom',  name: 'Personalizada', tier: 'free'  },
];

export const POINTS_STYLES: Array<{ id: PointsStyleId; label: string; tier: Tier }> = [
  { id: 'number', label: 'Número',    tier: 'free' },
  { id: 'bar',    label: 'Barra',     tier: 'basic' },
  { id: 'stamps', label: 'Sellos',    tier: 'basic' },
  { id: 'stars',  label: 'Estrellas', tier: 'elite' },
];

export const STAMP_SHAPES: Array<{ id: StampShapeId; label: string; tier: Tier }> = [
  { id: 'square',  label: 'Cuadrado', tier: 'basic' },
  { id: 'circle',  label: 'Círculo',  tier: 'basic' },
  { id: 'pill',    label: 'Píldora',  tier: 'basic' },
  { id: 'diamond', label: 'Diamante', tier: 'elite' },
  { id: 'hexagon', label: 'Hexágono', tier: 'elite' },
];

/** Íconos de sello sin el componente: id/label/tier/categoría y palabras de búsqueda (`en`) de STAMP_ICONS_EXTENDED. */
export const STAMP_ICON_CATALOG: Array<{ id: string; label: string; tier: Tier; category: string; keywords: string }> = [
  { id: 'check', label: 'Check', tier: 'free', category: 'Genéricos', keywords: 'check mark tick done' },
  { id: 'star', label: 'Estrella', tier: 'basic', category: 'Genéricos', keywords: 'star favorite rating' },
  { id: 'heart', label: 'Corazón', tier: 'basic', category: 'Genéricos', keywords: 'heart love like' },
  { id: 'gift', label: 'Regalo', tier: 'basic', category: 'Genéricos', keywords: 'gift present reward prize' },
  { id: 'crown', label: 'Corona', tier: 'basic', category: 'Genéricos', keywords: 'crown king queen royal vip' },
  { id: 'gem', label: 'Gema', tier: 'basic', category: 'Genéricos', keywords: 'gem diamond jewel luxury elite' },
  { id: 'shield', label: 'Escudo', tier: 'basic', category: 'Genéricos', keywords: 'shield protect security badge' },
  { id: 'flame', label: 'Fuego', tier: 'basic', category: 'Genéricos', keywords: 'flame fire hot streak' },
  { id: 'zap', label: 'Rayo', tier: 'basic', category: 'Genéricos', keywords: 'zap lightning bolt energy power' },
  { id: 'coffee', label: 'Café', tier: 'basic', category: 'Cafetería & Snacks', keywords: 'coffee cup espresso latte' },
  { id: 'croissant', label: 'Croissant', tier: 'basic', category: 'Cafetería & Snacks', keywords: 'croissant pastry bakery bread' },
  { id: 'cup-soda', label: 'Bebida', tier: 'basic', category: 'Cafetería & Snacks', keywords: 'cup soda drink beverage juice' },
  { id: 'ice-cream', label: 'Helado', tier: 'basic', category: 'Cafetería & Snacks', keywords: 'ice cream dessert sweet gelato' },
  { id: 'cake', label: 'Pastel', tier: 'basic', category: 'Cafetería & Snacks', keywords: 'cake birthday dessert sweet bake' },
  { id: 'bean', label: 'Grano', tier: 'basic', category: 'Cafetería & Snacks', keywords: 'bean coffee grain seed' },
  { id: 'milk', label: 'Leche', tier: 'basic', category: 'Cafetería & Snacks', keywords: 'milk dairy drink bottle' },
  { id: 'cookie', label: 'Galleta', tier: 'basic', category: 'Cafetería & Snacks', keywords: 'cookie biscuit snack sweet' },
  { id: 'utensils', label: 'Cubiertos', tier: 'basic', category: 'Restaurante', keywords: 'utensils fork knife restaurant food' },
  { id: 'pizza', label: 'Pizza', tier: 'basic', category: 'Restaurante', keywords: 'pizza slice italian food' },
  { id: 'chef-hat', label: 'Chef', tier: 'basic', category: 'Restaurante', keywords: 'chef hat cook kitchen restaurant' },
  { id: 'sandwich', label: 'Sándwich', tier: 'basic', category: 'Restaurante', keywords: 'sandwich burger food lunch' },
  { id: 'beef', label: 'Carne', tier: 'basic', category: 'Restaurante', keywords: 'beef meat steak grill bbq' },
  { id: 'fish', label: 'Pescado', tier: 'basic', category: 'Restaurante', keywords: 'fish seafood sushi ocean' },
  { id: 'salad', label: 'Ensalada', tier: 'basic', category: 'Restaurante', keywords: 'salad healthy vegetable green' },
  { id: 'soup', label: 'Sopa', tier: 'basic', category: 'Restaurante', keywords: 'soup bowl warm broth' },
  { id: 'scissors', label: 'Tijeras', tier: 'basic', category: 'Belleza & Salud', keywords: 'scissors cut hair salon barber' },
  { id: 'sparkles', label: 'Brillos', tier: 'basic', category: 'Belleza & Salud', keywords: 'sparkles glitter shine beauty glow' },
  { id: 'flower', label: 'Flor', tier: 'basic', category: 'Belleza & Salud', keywords: 'flower nature bloom spa wellness' },
  { id: 'droplets', label: 'Gotas', tier: 'basic', category: 'Belleza & Salud', keywords: 'droplets water hydration spa' },
  { id: 'wind', label: 'Viento', tier: 'basic', category: 'Belleza & Salud', keywords: 'wind air breeze spa relax' },
  { id: 'smile', label: 'Sonrisa', tier: 'basic', category: 'Belleza & Salud', keywords: 'smile happy face emoji' },
  { id: 'moon', label: 'Luna', tier: 'basic', category: 'Belleza & Salud', keywords: 'moon night sleep relax rest' },
  { id: 'sun', label: 'Sol', tier: 'basic', category: 'Belleza & Salud', keywords: 'sun light day bright energy' },
  { id: 'shopping-bag', label: 'Bolsa', tier: 'basic', category: 'Retail & Moda', keywords: 'shopping bag cart purchase store' },
  { id: 'tag', label: 'Etiqueta', tier: 'basic', category: 'Retail & Moda', keywords: 'tag label price discount sale' },
  { id: 'shirt', label: 'Ropa', tier: 'basic', category: 'Retail & Moda', keywords: 'shirt clothes fashion apparel tshirt' },
  { id: 'glasses', label: 'Lentes', tier: 'basic', category: 'Retail & Moda', keywords: 'glasses sunglasses eyewear optical' },
  { id: 'watch', label: 'Reloj', tier: 'basic', category: 'Retail & Moda', keywords: 'watch clock time accessories' },
  { id: 'footprints', label: 'Zapatillas', tier: 'basic', category: 'Retail & Moda', keywords: 'footprints shoes sneakers steps walk' },
  { id: 'dumbbell', label: 'Pesas', tier: 'basic', category: 'Otros', keywords: 'dumbbell gym fitness workout weights' },
  { id: 'bike', label: 'Bicicleta', tier: 'basic', category: 'Otros', keywords: 'bike bicycle cycling sport' },
  { id: 'trophy', label: 'Trofeo', tier: 'basic', category: 'Otros', keywords: 'trophy award winner prize achievement' },
  { id: 'music', label: 'Música', tier: 'basic', category: 'Otros', keywords: 'music note song sound audio' },
  { id: 'headphones', label: 'Auriculares', tier: 'basic', category: 'Otros', keywords: 'headphones audio music earphones' },
  { id: 'gamepad2', label: 'Videojuegos', tier: 'basic', category: 'Otros', keywords: 'gamepad gaming controller video game' },
  { id: 'camera', label: 'Cámara', tier: 'basic', category: 'Otros', keywords: 'camera photo picture photography' },
  { id: 'car', label: 'Auto', tier: 'basic', category: 'Otros', keywords: 'car vehicle automobile transport drive' },
  { id: 'plane', label: 'Avión', tier: 'basic', category: 'Otros', keywords: 'plane airplane travel flight trip' },
  { id: 'home', label: 'Casa', tier: 'basic', category: 'Otros', keywords: 'home house building real estate' },
  { id: 'leaf', label: 'Hoja', tier: 'basic', category: 'Otros', keywords: 'leaf nature eco green organic plant' },
  { id: 'globe', label: 'Globo', tier: 'basic', category: 'Otros', keywords: 'globe world earth travel international' },
  { id: 'rocket', label: 'Cohete', tier: 'basic', category: 'Otros', keywords: 'rocket launch space startup boost' },
  { id: 'graduation-cap', label: 'Graduación', tier: 'basic', category: 'Educación & Tech', keywords: 'graduation cap diploma school university' },
  { id: 'book-open', label: 'Libro', tier: 'basic', category: 'Educación & Tech', keywords: 'book open read library education study' },
  { id: 'pencil', label: 'Lápiz', tier: 'basic', category: 'Educación & Tech', keywords: 'pencil write draw school art' },
  { id: 'laptop', label: 'Laptop', tier: 'basic', category: 'Educación & Tech', keywords: 'laptop computer tech digital work' },
  { id: 'smartphone', label: 'Teléfono', tier: 'basic', category: 'Educación & Tech', keywords: 'smartphone phone mobile cell' },
  { id: 'heart-pulse', label: 'Pulso', tier: 'basic', category: 'Salud', keywords: 'heart pulse health medical cardio' },
  { id: 'pill', label: 'Pastilla', tier: 'basic', category: 'Salud', keywords: 'pill medicine pharmacy drug health' },
  { id: 'stethoscope', label: 'Estetoscopio', tier: 'basic', category: 'Salud', keywords: 'stethoscope doctor medical clinic' },
  { id: 'waves', label: 'Ondas', tier: 'basic', category: 'Salud', keywords: 'waves water spa wellness relax ocean' },
  { id: 'banknote', label: 'Billete', tier: 'basic', category: 'Finanzas', keywords: 'banknote money cash bill finance' },
  { id: 'credit-card', label: 'Tarjeta', tier: 'basic', category: 'Finanzas', keywords: 'credit card payment bank finance' },
  { id: 'coins', label: 'Monedas', tier: 'basic', category: 'Finanzas', keywords: 'coins money savings gold currency' },
  { id: 'paw-print', label: 'Huella', tier: 'basic', category: 'Mascotas', keywords: 'paw print pet dog cat animal' },
  { id: 'bird', label: 'Pájaro', tier: 'basic', category: 'Mascotas', keywords: 'bird parrot pet animal nature' },
  { id: 'rabbit', label: 'Conejo', tier: 'basic', category: 'Mascotas', keywords: 'rabbit bunny pet animal cute' },
  { id: 'popcorn', label: 'Palomitas', tier: 'basic', category: 'Entretenimiento', keywords: 'popcorn cinema movie film entertainment' },
  { id: 'film', label: 'Película', tier: 'basic', category: 'Entretenimiento', keywords: 'film movie cinema reel video' },
  { id: 'dices', label: 'Dados', tier: 'basic', category: 'Entretenimiento', keywords: 'dice game board play luck fun' },
  { id: 'map-pin', label: 'Ubicación', tier: 'basic', category: 'Transporte', keywords: 'map pin location place destination gps' },
  { id: 'bus', label: 'Bus', tier: 'basic', category: 'Transporte', keywords: 'bus transport public commute' },
  { id: 'train', label: 'Tren', tier: 'basic', category: 'Transporte', keywords: 'train rail metro transport commute' },
  { id: 'palette', label: 'Paleta', tier: 'basic', category: 'Arte', keywords: 'palette paint art color artist' },
  { id: 'brush', label: 'Pincel', tier: 'basic', category: 'Arte', keywords: 'brush paint art artist design' },
  { id: 'mountain', label: 'Montaña', tier: 'basic', category: 'Naturaleza', keywords: 'mountain hike outdoor nature adventure' },
  { id: 'trees', label: 'Árboles', tier: 'basic', category: 'Naturaleza', keywords: 'trees forest park nature eco green' },
  { id: 'wheat', label: 'Trigo', tier: 'basic', category: 'Naturaleza', keywords: 'wheat grain bread bakery organic farm' },
  { id: 'apple', label: 'Manzana', tier: 'basic', category: 'Comida & Bebida', keywords: 'apple fruit healthy food natural' },
  { id: 'wine', label: 'Vino', tier: 'basic', category: 'Comida & Bebida', keywords: 'wine glass drink alcohol bar beverage' },
  { id: 'beer', label: 'Cerveza', tier: 'basic', category: 'Comida & Bebida', keywords: 'beer drink bar pub alcohol hop' },
  { id: 'candy', label: 'Caramelo', tier: 'basic', category: 'Comida & Bebida', keywords: 'candy sweets dessert sugar treat' },
  { id: 'lollipop', label: 'Paleta', tier: 'basic', category: 'Comida & Bebida', keywords: 'lollipop candy sweet treat kids' },
  { id: 'hammer', label: 'Martillo', tier: 'basic', category: 'Servicios', keywords: 'hammer tool build repair construction' },
  { id: 'wrench', label: 'Llave', tier: 'basic', category: 'Servicios', keywords: 'wrench tool repair fix mechanic' },
  { id: 'baby', label: 'Bebé', tier: 'basic', category: 'Servicios', keywords: 'baby child family kids infant' },
  { id: 'custom', label: 'Imagen propia', tier: 'elite', category: 'Personalizado', keywords: 'custom image upload logo photo png svg' },
];

// ── Más opciones del builder (la web y la API móvil leen las mismas) ─────────

export type CardType = 'points' | 'stamps';
export type PatternId = 'none' | 'dots' | 'lines' | 'grid' | 'diagonal';
export type QrStyleId = 'simple' | 'colored' | 'logo';
export type CustomLayoutId = 'stack' | 'centered' | 'split';

/** Patrón sobre la tarjeta. Sin patrón es gratis; el resto es Elite. El CSS vive en card-renderer (PATTERNS). */
export const PATTERN_OPTIONS: Array<{ id: PatternId; label: string; tier: Tier }> = [
  { id: 'none',     label: 'Sin patrón', tier: 'free'  },
  { id: 'dots',     label: 'Puntos',     tier: 'elite' },
  { id: 'lines',    label: 'Líneas',     tier: 'elite' },
  { id: 'grid',     label: 'Grid',       tier: 'elite' },
  { id: 'diagonal', label: 'Diagonal',   tier: 'elite' },
];

/** Textos del distintivo. Wallet lo corta a 24 caracteres (`walletExtras`). */
export const BADGE_OPTIONS = ['Cliente VIP', 'Cliente frecuente', 'Miembro fundador', 'Miembro oro', 'Miembro plata', 'Miembro bronce'];
export const BADGE_MAX_LENGTH = 24;

/** Combinaciones de color sugeridas: `start` es el color oscuro del degradado y `end` el color principal. */
export const GRADIENT_COMBOS: Array<{ id: string; name: string; start: string; end: string }> = [
  { id: 'fuego',     name: 'Fuego',     start: '#1A0806', end: '#E8341A' },
  { id: 'aurora',    name: 'Aurora',    start: '#0A1628', end: '#3B82F6' },
  { id: 'esmeralda', name: 'Esmeralda', start: '#021208', end: '#1A8C5B' },
  { id: 'rosa',      name: 'Rosa',      start: '#1A0612', end: '#E84B8A' },
  { id: 'violeta',   name: 'Violeta',   start: '#09061A', end: '#9B3FE8' },
  { id: 'sunset',    name: 'Sunset',    start: '#6B0F1A', end: '#F5A623' },
  { id: 'teal',      name: 'Teal',      start: '#021010', end: '#00A8A0' },
  { id: 'ambar',     name: 'Ámbar',     start: '#100B04', end: '#C17D3C' },
];

/**
 * Las tres claves que guarda una combinación de color (inicio = oscuro, final =
 * principal). La web y la app guardan exactamente esto.
 */
export function gradientComboDesign(start: string, end: string) {
  const A = start.toUpperCase();
  const B = end.toUpperCase();
  return {
    customPrimary: B,
    customGradDark: A,
    customGradient: { id: 'custom', primary: B, bg: `linear-gradient(135deg,${A} 0%,${A}CC 50%,${B} 100%)`, name: 'Custom' },
  };
}

/** Estilo del QR del póster impreso. En Wallet el QR siempre sale negro sobre blanco. */
export const QR_STYLES: Array<{ id: QrStyleId; label: string }> = [
  { id: 'simple',  label: 'Negro' },
  { id: 'colored', label: 'Color de la tarjeta' },
  { id: 'logo',    label: 'Color y logo al centro' },
];

/** Distribución de la plantilla Personalizada. */
export const CUSTOM_LAYOUTS: Array<{ id: CustomLayoutId; label: string }> = [
  { id: 'stack',    label: 'Vertical' },
  { id: 'centered', label: 'Centrado' },
  { id: 'split',    label: 'Acento'   },
];

/** Elementos que se pueden ocultar en la plantilla Personalizada (clave booleana del diseño). */
export const CUSTOM_ELEMENTS: Array<{ key: string; label: string }> = [
  { key: 'customElemBiz',      label: 'Nombre del negocio' },
  { key: 'customElemCardName', label: 'Tipo de tarjeta'    },
  { key: 'customElemPoints',   label: 'Puntos'             },
  { key: 'customElemMember',   label: 'Nombre del cliente' },
  { key: 'customElemQr',       label: 'Código QR'          },
  { key: 'customElemLogo',     label: 'Logo / badge'       },
];

export type FreeElemId = 'biz' | 'cardname' | 'points' | 'member' | 'qr' | 'logo';
export interface FreeLayoutElem {
  id: FreeElemId;
  x: number;   // px en el espacio de 380 de ancho de la tarjeta
  y: number;   // px en el espacio de 230 de alto
  visible: boolean;
  fontSize: number;
  color: string;
  fontWeight: number;
}

export function defaultFreeElems(pal: { primary: string }): FreeLayoutElem[] {
  return [
    { id: 'biz',      x: 22,  y: 22,  visible: true, fontSize: 15, color: pal.primary,               fontWeight: 800 },
    { id: 'cardname', x: 22,  y: 42,  visible: true, fontSize: 9,  color: 'rgba(255,255,255,0.35)',  fontWeight: 400 },
    { id: 'logo',     x: 326, y: 20,  visible: true, fontSize: 32, color: pal.primary,               fontWeight: 800 },
    { id: 'points',   x: 22,  y: 105, visible: true, fontSize: 52, color: '#fff',                    fontWeight: 900 },
    { id: 'member',   x: 22,  y: 182, visible: true, fontSize: 12, color: 'rgba(255,255,255,0.65)', fontWeight: 500 },
    { id: 'qr',       x: 316, y: 174, visible: true, fontSize: 42, color: 'rgba(255,255,255,0.55)', fontWeight: 400 },
  ];
}

export function defaultFreeElemsBack(pal: { primary: string }): FreeLayoutElem[] {
  return [
    { id: 'biz',    x: 18, y: 14, visible: true, fontSize: 10, color: pal.primary, fontWeight: 800 },
    { id: 'points', x: 18, y: 50, visible: true, fontSize: 44, color: pal.primary, fontWeight: 900 },
  ];
}

/**
 * Lo que se edita de cada elemento del modo libre sin arrastrarlo: etiqueta,
 * rango del tamaño (null = sin control de tamaño) y si se le cambia el color.
 * `stampsLabel` reemplaza la etiqueta en tarjetas de sellos.
 */
export interface FreeElementOption {
  id: FreeElemId;
  label: string;
  stampsLabel?: string;
  minSize: number | null;
  maxSize: number | null;
  colorEditable: boolean;
}

export const FREE_ELEMENTS: { front: FreeElementOption[]; back: FreeElementOption[] } = {
  front: [
    { id: 'biz',      label: 'Nombre del negocio', minSize: 6,  maxSize: 28, colorEditable: true  },
    { id: 'cardname', label: 'Nombre de tarjeta',  minSize: 6,  maxSize: 28, colorEditable: true  },
    { id: 'logo',     label: 'Logo',               minSize: 18, maxSize: 60, colorEditable: false },
    { id: 'points',   label: 'Puntos', stampsLabel: 'Sellos', minSize: 20, maxSize: 80, colorEditable: true },
    { id: 'member',   label: 'Miembro',            minSize: 6,  maxSize: 28, colorEditable: true  },
    { id: 'qr',       label: 'Código QR',          minSize: 6,  maxSize: 28, colorEditable: false },
  ],
  // El reverso libre solo existe en tarjetas de sellos (como en la web).
  back: [
    { id: 'biz',    label: 'Nombre del negocio', minSize: 7,    maxSize: 22,   colorEditable: false },
    { id: 'points', label: 'Grid de sellos',     minSize: null, maxSize: null, colorEditable: false },
  ],
};

/** Estilo de puntos por defecto según el tipo: los sellos se ven como sellos y los puntos como número. */
export function defaultPointsStyle(cardType: CardType): PointsStyleId {
  return cardType === 'stamps' ? 'stamps' : 'number';
}

/**
 * Valores por defecto del diseño (los mismos de DEFAULT_BUILDER). Una clave que
 * falta en el diseño guardado se pinta con este valor, así que cuenta como "ya
 * en la tarjeta" para el candado del plan.
 */
export const DEFAULT_DESIGN = {
  cardType: 'stamps' as CardType,
  template: 'classic' as TemplateId,
  palette: 'coral',
  businessName: 'Tu Negocio',
  cardName: 'Tarjeta de Fidelidad',
  pattern: 'none' as PatternId,
  pointsStyle: 'number' as PointsStyleId,
  showBadge: false,
  badgeText: 'Cliente VIP',
  showMemberNum: false,
  qrStyle: 'simple' as QrStyleId,
  stampIcon: 'check' as const,
  stampShape: 'square' as StampShapeId,
  gradientStyle: 'diagonal' as GradientStyleId,
  customLayout: 'stack' as CustomLayoutId,
  customElemBiz: true,
  customElemCardName: true,
  customElemPoints: true,
  customElemMember: true,
  customElemQr: true,
  customElemLogo: true,
  specialEffect: 'none' as SpecialEffectId,
  freeLayout: false,
};

/** El valor que se pinta cuando el diseño no trae `key` (el estilo de puntos depende del tipo). */
export function designDefault(key: string, design: Record<string, unknown> | null | undefined): unknown {
  if (key === 'pointsStyle') return defaultPointsStyle(design?.cardType === 'points' ? 'points' : 'stamps');
  return (DEFAULT_DESIGN as Record<string, unknown>)[key];
}

/**
 * Plantillas por rubro: un toque aplica varias claves del diseño. `tier` es el
 * plan que pide la opción más alta del preset (plantilla, estilo o ícono).
 * `icon` es el nombre del ícono de lucide (la web lo pinta; la app usa su símbolo).
 */
export interface BusinessPreset {
  id: string;
  name: string;
  description: string;
  icon: string;
  cardType: CardType;
  tier: Tier;
  design: { template: TemplateId; palette: string; businessName: string; cardName: string; pointsStyle: PointsStyleId; stampIcon?: string };
}

const RAW_PRESETS: Array<Omit<BusinessPreset, 'tier'>> = [
  // Sellos
  { id: 'cafe',   name: 'Cafetería',        description: 'Warm & clásico',       icon: 'coffee',           cardType: 'stamps', design: { template: 'classic', palette: 'amber',   businessName: 'Café Aroma',     cardName: 'Stamp Card',   pointsStyle: 'stamps', stampIcon: 'coffee'    } },
  { id: 'salon',  name: 'Salón de Belleza', description: 'Editorial & elegante', icon: 'scissors',         cardType: 'stamps', design: { template: 'paper',   palette: 'teal',    businessName: 'Studio Belle',   cardName: 'Beauty Pass',  pointsStyle: 'stamps', stampIcon: 'scissors'  } },
  { id: 'gym',    name: 'Gym / Fitness',    description: 'Dark & potente',       icon: 'dumbbell',         cardType: 'stamps', design: { template: 'carbon',  palette: 'coral',   businessName: 'Power Gym',      cardName: 'Fitness Card', pointsStyle: 'stamps', stampIcon: 'dumbbell'  } },
  { id: 'bar',    name: 'Bar / Drinks',     description: 'Neon & nocturno',      icon: 'beer',             cardType: 'stamps', design: { template: 'neon',    palette: 'violet',  businessName: 'Night Lounge',   cardName: 'Night Pass',   pointsStyle: 'stamps', stampIcon: 'cup-soda'  } },
  { id: 'bakery', name: 'Panadería',        description: 'Minimal & artesanal',  icon: 'croissant',        cardType: 'stamps', design: { template: 'minimal', palette: 'amber',   businessName: 'La Boulangerie', cardName: 'Bread Lover',  pointsStyle: 'stamps', stampIcon: 'croissant' } },
  { id: 'food',   name: 'Restaurante',      description: 'Bold & energético',    icon: 'utensils-crossed', cardType: 'stamps', design: { template: 'bold',    palette: 'emerald', businessName: 'Sabor & Co.',    cardName: 'Foodie Card',  pointsStyle: 'stamps', stampIcon: 'utensils'  } },
  // Puntos
  { id: 'restaurant-pts', name: 'Restaurante',    description: 'Luxury & gourmet',    icon: 'utensils-crossed', cardType: 'points', design: { template: 'luxury', palette: 'emerald', businessName: 'Casa Gourmet',  cardName: 'Club Gastronómico', pointsStyle: 'number' } },
  { id: 'spa',            name: 'Spa & Wellness', description: 'Marble & premium',    icon: 'leaf',             cardType: 'points', design: { template: 'marble', palette: 'violet',  businessName: 'Zen Spa',       cardName: 'Wellness Club',     pointsStyle: 'number' } },
  { id: 'hotel',          name: 'Hotel',          description: 'Carbon & exclusivo',  icon: 'home',             cardType: 'points', design: { template: 'carbon', palette: 'amber',   businessName: 'Grand Hotel',   cardName: 'Loyalty Suite',     pointsStyle: 'number' } },
  { id: 'retail',         name: 'Retail / Moda',  description: 'Gold & aspiracional', icon: 'shopping-bag',     cardType: 'points', design: { template: 'gold',   palette: 'amber',   businessName: 'Fashion Store', cardName: 'VIP Member',        pointsStyle: 'number' } },
  { id: 'classes',        name: 'Academia',       description: 'Glass & moderno',     icon: 'book-open',        cardType: 'points', design: { template: 'glass',  palette: 'indigo',  businessName: 'EduPlus',       cardName: 'Premium Pass',      pointsStyle: 'number' } },
  { id: 'tech',           name: 'Tecnología',     description: 'Night & digital',     icon: 'monitor',          cardType: 'points', design: { template: 'night',  palette: 'indigo',  businessName: 'TechHub',       cardName: 'Tech Points',       pointsStyle: 'number' } },
  { id: 'music',          name: 'Música / Arte',  description: 'Neon & creativo',     icon: 'music',            cardType: 'points', design: { template: 'neon',   palette: 'violet',  businessName: 'Música Studio', cardName: 'Artist Pass',       pointsStyle: 'number' } },
  { id: 'jewelry',        name: 'Joyería',        description: 'Marble & lujoso',     icon: 'gem',              cardType: 'points', design: { template: 'marble', palette: 'amber',   businessName: 'Joyería Élite', cardName: 'Gold Member',       pointsStyle: 'number' } },
];

function highestTier(tiers: Tier[]): Tier {
  return tiers.reduce<Tier>((max, t) => (TIER_ORDER[t] > TIER_ORDER[max] ? t : max), 'free');
}

/** Tier de una opción de diseño por clave e id (o 'free' si la opción no tiene plan). */
export function optionTier(key: string, id: unknown): Tier {
  if (typeof id !== 'string') return 'free';
  const lists: Record<string, Array<{ id: string; tier: Tier }>> = {
    template: TEMPLATES,
    pointsStyle: POINTS_STYLES,
    stampShape: STAMP_SHAPES,
    stampIcon: STAMP_ICON_CATALOG,
    pattern: PATTERN_OPTIONS,
  };
  return lists[key]?.find((o) => o.id === id)?.tier ?? 'free';
}

export const BUSINESS_PRESETS: BusinessPreset[] = RAW_PRESETS.map((p) => ({
  ...p,
  tier: highestTier(Object.entries(p.design).map(([key, value]) => optionTier(key, value))),
}));
