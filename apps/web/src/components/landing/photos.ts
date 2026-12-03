/**
 * Fotografías de Unsplash (licencia Unsplash: uso comercial libre, sin atribución obligatoria).
 * Se sirven desde el CDN de Unsplash con el ancho que pide cada uso.
 */
const base = (id: string) => `https://images.unsplash.com/photo-${id}`;

export const PHOTOS = {
  /** Mano con iPhone sobre mesa de madera, con un café. Unsplash: woman-uses-a-smartphone-on-a-table-DLmjwSgXGQg */
  phoneOnTable: base('1746014602051-7df113ffcd6e'),
  /** Vitrina de panadería con pan en canastos. Unsplash: brown-bread-on-clear-glass-display-counter-ZIjdTtJ4YOs */
  bakeryWindow: base('1620830958756-46335282c574'),
  /** Barista sirviendo café de una jarra. Unsplash: person-pouring-water-on-clear-glass-cup-M0rRfO4GoTo */
  baristaPour: base('1588587170878-270744d7ed5c'),
  /** Hombre detrás del mostrador de un café. Unsplash: man-wearing-brown-cap-in-across-menu-board-qbC9hh0aRiY */
  counterMan: base('1551529563-fce9529e67ac'),
  /** Interior cálido de panadería. Unsplash: pastries-displayed-on-a-shelf-in-a-bakery-GAineoqNbbI */
  bakeryInterior: base('1777709350429-d152848a698e'),
} as const;

export function photo(src: string, width: number, quality = 72) {
  return `${src}?w=${width}&q=${quality}&auto=format&fit=crop`;
}
