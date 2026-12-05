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

/** Íconos de sello sin el componente: el id/label/tier/categoría de STAMP_ICONS_EXTENDED. */
export const STAMP_ICON_CATALOG: Array<{ id: string; label: string; tier: Tier; category: string }> = [
  { id: 'check', label: 'Check', tier: 'free', category: 'Genéricos' },
  { id: 'star', label: 'Estrella', tier: 'basic', category: 'Genéricos' },
  { id: 'heart', label: 'Corazón', tier: 'basic', category: 'Genéricos' },
  { id: 'gift', label: 'Regalo', tier: 'basic', category: 'Genéricos' },
  { id: 'crown', label: 'Corona', tier: 'basic', category: 'Genéricos' },
  { id: 'gem', label: 'Gema', tier: 'basic', category: 'Genéricos' },
  { id: 'shield', label: 'Escudo', tier: 'basic', category: 'Genéricos' },
  { id: 'flame', label: 'Fuego', tier: 'basic', category: 'Genéricos' },
  { id: 'zap', label: 'Rayo', tier: 'basic', category: 'Genéricos' },
  { id: 'coffee', label: 'Café', tier: 'basic', category: 'Cafetería & Snacks' },
  { id: 'croissant', label: 'Croissant', tier: 'basic', category: 'Cafetería & Snacks' },
  { id: 'cup-soda', label: 'Bebida', tier: 'basic', category: 'Cafetería & Snacks' },
  { id: 'ice-cream', label: 'Helado', tier: 'basic', category: 'Cafetería & Snacks' },
  { id: 'cake', label: 'Pastel', tier: 'basic', category: 'Cafetería & Snacks' },
  { id: 'bean', label: 'Grano', tier: 'basic', category: 'Cafetería & Snacks' },
  { id: 'milk', label: 'Leche', tier: 'basic', category: 'Cafetería & Snacks' },
  { id: 'cookie', label: 'Galleta', tier: 'basic', category: 'Cafetería & Snacks' },
  { id: 'utensils', label: 'Cubiertos', tier: 'basic', category: 'Restaurante' },
  { id: 'pizza', label: 'Pizza', tier: 'basic', category: 'Restaurante' },
  { id: 'chef-hat', label: 'Chef', tier: 'basic', category: 'Restaurante' },
  { id: 'sandwich', label: 'Sándwich', tier: 'basic', category: 'Restaurante' },
  { id: 'beef', label: 'Carne', tier: 'basic', category: 'Restaurante' },
  { id: 'fish', label: 'Pescado', tier: 'basic', category: 'Restaurante' },
  { id: 'salad', label: 'Ensalada', tier: 'basic', category: 'Restaurante' },
  { id: 'soup', label: 'Sopa', tier: 'basic', category: 'Restaurante' },
  { id: 'scissors', label: 'Tijeras', tier: 'basic', category: 'Belleza & Salud' },
  { id: 'sparkles', label: 'Brillos', tier: 'basic', category: 'Belleza & Salud' },
  { id: 'flower', label: 'Flor', tier: 'basic', category: 'Belleza & Salud' },
  { id: 'droplets', label: 'Gotas', tier: 'basic', category: 'Belleza & Salud' },
  { id: 'wind', label: 'Viento', tier: 'basic', category: 'Belleza & Salud' },
  { id: 'smile', label: 'Sonrisa', tier: 'basic', category: 'Belleza & Salud' },
  { id: 'moon', label: 'Luna', tier: 'basic', category: 'Belleza & Salud' },
  { id: 'sun', label: 'Sol', tier: 'basic', category: 'Belleza & Salud' },
  { id: 'shopping-bag', label: 'Bolsa', tier: 'basic', category: 'Retail & Moda' },
  { id: 'tag', label: 'Etiqueta', tier: 'basic', category: 'Retail & Moda' },
  { id: 'shirt', label: 'Ropa', tier: 'basic', category: 'Retail & Moda' },
  { id: 'glasses', label: 'Lentes', tier: 'basic', category: 'Retail & Moda' },
  { id: 'watch', label: 'Reloj', tier: 'basic', category: 'Retail & Moda' },
  { id: 'footprints', label: 'Zapatillas', tier: 'basic', category: 'Retail & Moda' },
  { id: 'dumbbell', label: 'Pesas', tier: 'basic', category: 'Otros' },
  { id: 'bike', label: 'Bicicleta', tier: 'basic', category: 'Otros' },
  { id: 'trophy', label: 'Trofeo', tier: 'basic', category: 'Otros' },
  { id: 'music', label: 'Música', tier: 'basic', category: 'Otros' },
  { id: 'headphones', label: 'Auriculares', tier: 'basic', category: 'Otros' },
  { id: 'gamepad2', label: 'Videojuegos', tier: 'basic', category: 'Otros' },
  { id: 'camera', label: 'Cámara', tier: 'basic', category: 'Otros' },
  { id: 'car', label: 'Auto', tier: 'basic', category: 'Otros' },
  { id: 'plane', label: 'Avión', tier: 'basic', category: 'Otros' },
  { id: 'home', label: 'Casa', tier: 'basic', category: 'Otros' },
  { id: 'leaf', label: 'Hoja', tier: 'basic', category: 'Otros' },
  { id: 'globe', label: 'Globo', tier: 'basic', category: 'Otros' },
  { id: 'rocket', label: 'Cohete', tier: 'basic', category: 'Otros' },
  { id: 'graduation-cap', label: 'Graduación', tier: 'basic', category: 'Educación & Tech' },
  { id: 'book-open', label: 'Libro', tier: 'basic', category: 'Educación & Tech' },
  { id: 'pencil', label: 'Lápiz', tier: 'basic', category: 'Educación & Tech' },
  { id: 'laptop', label: 'Laptop', tier: 'basic', category: 'Educación & Tech' },
  { id: 'smartphone', label: 'Teléfono', tier: 'basic', category: 'Educación & Tech' },
  { id: 'heart-pulse', label: 'Pulso', tier: 'basic', category: 'Salud' },
  { id: 'pill', label: 'Pastilla', tier: 'basic', category: 'Salud' },
  { id: 'stethoscope', label: 'Estetoscopio', tier: 'basic', category: 'Salud' },
  { id: 'waves', label: 'Ondas', tier: 'basic', category: 'Salud' },
  { id: 'banknote', label: 'Billete', tier: 'basic', category: 'Finanzas' },
  { id: 'credit-card', label: 'Tarjeta', tier: 'basic', category: 'Finanzas' },
  { id: 'coins', label: 'Monedas', tier: 'basic', category: 'Finanzas' },
  { id: 'paw-print', label: 'Huella', tier: 'basic', category: 'Mascotas' },
  { id: 'bird', label: 'Pájaro', tier: 'basic', category: 'Mascotas' },
  { id: 'rabbit', label: 'Conejo', tier: 'basic', category: 'Mascotas' },
  { id: 'popcorn', label: 'Palomitas', tier: 'basic', category: 'Entretenimiento' },
  { id: 'film', label: 'Película', tier: 'basic', category: 'Entretenimiento' },
  { id: 'dices', label: 'Dados', tier: 'basic', category: 'Entretenimiento' },
  { id: 'map-pin', label: 'Ubicación', tier: 'basic', category: 'Transporte' },
  { id: 'bus', label: 'Bus', tier: 'basic', category: 'Transporte' },
  { id: 'train', label: 'Tren', tier: 'basic', category: 'Transporte' },
  { id: 'palette', label: 'Paleta', tier: 'basic', category: 'Arte' },
  { id: 'brush', label: 'Pincel', tier: 'basic', category: 'Arte' },
  { id: 'mountain', label: 'Montaña', tier: 'basic', category: 'Naturaleza' },
  { id: 'trees', label: 'Árboles', tier: 'basic', category: 'Naturaleza' },
  { id: 'wheat', label: 'Trigo', tier: 'basic', category: 'Naturaleza' },
  { id: 'apple', label: 'Manzana', tier: 'basic', category: 'Comida & Bebida' },
  { id: 'wine', label: 'Vino', tier: 'basic', category: 'Comida & Bebida' },
  { id: 'beer', label: 'Cerveza', tier: 'basic', category: 'Comida & Bebida' },
  { id: 'candy', label: 'Caramelo', tier: 'basic', category: 'Comida & Bebida' },
  { id: 'lollipop', label: 'Paleta', tier: 'basic', category: 'Comida & Bebida' },
  { id: 'hammer', label: 'Martillo', tier: 'basic', category: 'Servicios' },
  { id: 'wrench', label: 'Llave', tier: 'basic', category: 'Servicios' },
  { id: 'baby', label: 'Bebé', tier: 'basic', category: 'Servicios' },
  { id: 'custom', label: 'Imagen propia', tier: 'elite', category: 'Personalizado' },
];
