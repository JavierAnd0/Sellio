// Helpers puros de la pantalla de Clientes. Sin imports de servidor: llegan al cliente.

/** Minúsculas y sin tildes, para que "maria" encuentre "María". */
export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Dónde aparece lo buscado en el nombre, en posiciones del nombre original
 * (sin distinguir tildes ni mayúsculas). `null` si no aparece.
 */
export function nameMatchRange(
  name: string,
  query: string,
): [number, number] | null {
  const q = normalizeText(query);
  if (!q) return null;
  // Carácter a carácter, para que las posiciones sigan siendo las del nombre.
  const folded = Array.from(name, (ch) => {
    const f = ch
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    return f.length === 1 ? f : ch;
  }).join("");
  const at = folded.indexOf(q);
  return at < 0 ? null : [at, at + q.length];
}

export const digitsOf = (value: string) => value.replace(/\D/g, "");

/** Hasta 4 dígitos se buscan entre los últimos 4 del número ("los últimos dígitos"). */
export const SUFFIX_DIGITS = 4;

/** Dígitos de la consulta si es numérica (dígitos, espacios, +, -, paréntesis); si no, null. */
export function numericQuery(query: string): string | null {
  const q = normalizeText(query);
  const qDigits = digitsOf(q);
  return qDigits.length >= 1 && /^[\d\s+()-]+$/.test(q) ? qDigits : null;
}

/**
 * ¿El cliente coincide con lo que se escribió? En la caja se busca por
 * teléfono comparando solo dígitos. Con 1 a 4 dígitos se buscan dentro de los
 * últimos 4 del número: así, mientras se teclea lo que el cliente dicta
 * ("4", "45", "450", "4507"), ya van apareciendo. Con más, en cualquier parte
 * ("300 555" o el número completo).
 */
export function matchesCustomer(
  query: string,
  c: { name: string | null; phone: string; email: string | null },
): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const qDigits = numericQuery(q);
  if (qDigits) {
    const phone = digitsOf(c.phone);
    return qDigits.length <= SUFFIX_DIGITS
      ? phone.slice(-SUFFIX_DIGITS).includes(qDigits)
      : phone.includes(qDigits);
  }
  return (
    (c.name ? normalizeText(c.name).includes(q) : false) ||
    (c.email ? normalizeText(c.email).includes(q) : false)
  );
}

/**
 * Filtra y, en búsquedas por teléfono, pone primero los números que terminan
 * en esos dígitos. Conserva el orden de entrada dentro de cada grupo.
 */
export function searchCustomers<
  T extends { name: string | null; phone: string; email: string | null },
>(list: T[], query: string): T[] {
  const matches = list.filter((c) => matchesCustomer(query, c));
  const qDigits = numericQuery(query);
  if (!qDigits) return matches;
  const ends = (c: T) => digitsOf(c.phone).endsWith(qDigits);
  return [...matches.filter(ends), ...matches.filter((c) => !ends(c))];
}

/**
 * Dónde marcar los dígitos buscados dentro de los últimos 4: al final si
 * terminan así, si no, donde aparezcan. `null` si no hay que marcar.
 */
export function phoneHighlight(
  tail: string,
  query: string | null,
): [number, number] | null {
  if (!query || query.length > tail.length) return null;
  const at = tail.endsWith(query)
    ? tail.length - query.length
    : tail.indexOf(query);
  return at < 0 ? null : [at, at + query.length];
}

/**
 * Teléfono para leer en la caja: "300 123 4549" (sin el +57 de Colombia),
 * separado en el comienzo y los últimos 4 dígitos, que son los que se dictan.
 */
export function splitPhone(phone: string): { lead: string; tail: string } {
  let d = digitsOf(phone);
  if (d.length === 12 && d.startsWith("57")) d = d.slice(2);
  if (d.length === 10)
    return { lead: `${d.slice(0, 3)} ${d.slice(3, 6)} `, tail: d.slice(6) };
  const raw = phone.trim();
  return d.length > 4
    ? { lead: raw.slice(0, raw.length - 4), tail: raw.slice(-4) }
    : { lead: "", tail: raw };
}

export interface RewardStatus {
  /** Puede canjear ya. */
  canRedeem: boolean;
  /** Puntos que faltan para la próxima recompensa (0 si ya puede canjear). */
  missing: number;
  /** Avance hacia la próxima recompensa, 0–100. */
  percent: number;
}

export function rewardStatus(
  points: number,
  pointsForReward: number,
): RewardStatus {
  if (pointsForReward <= 0) return { canRedeem: false, missing: 0, percent: 0 };
  if (points >= pointsForReward)
    return { canRedeem: true, missing: 0, percent: 100 };
  return {
    canRedeem: false,
    missing: pointsForReward - points,
    percent: Math.round((points / pointsForReward) * 100),
  };
}

export const n = (value: number) => value.toLocaleString("es-CO");
/** "3 sellos" o "3 puntos", según el tipo de tarjeta. */
export const ptsFor =
  (cardType: "stamps" | "points" = "points") =>
  (value: number) =>
    `${n(value)} ${
      cardType === "stamps"
        ? value === 1 ? "sello" : "sellos"
        : value === 1 ? "punto" : "puntos"
    }`;
export const pts = ptsFor("points");

/** Primer nombre, para los avisos ("+10 a María"). */
export function firstName(name: string | null): string {
  return name?.trim().split(/\s+/)[0] || "el cliente";
}

/** Activo = movimiento en los últimos 30 días. */
export function isActive(
  lastActivity: Date | null,
  joinedAt: Date,
  now = Date.now(),
): boolean {
  const ref = lastActivity ?? joinedAt;
  return (now - ref.getTime()) / 86_400_000 <= 30;
}

/** "3 sep 2026": igual en el servidor y en cualquier navegador. */
export function shortDate(date: Date, timeZone?: string | null): string {
  const p = partsIn(date, safeZone(timeZone));
  return `${p.d} ${MONTHS[p.m - 1]} ${p.y}`;
}

/**
 * Fecha relativa en español ("Hoy, 14:05", "Hace 3 días"). `timeZone` es la
 * del comercio: en el servidor la zona por defecto suele ser UTC.
 */
/**
 * Zona válida del comercio; si falta o está mal escrita, la de Colombia (igual
 * que en el servidor), para que servidor y navegador muestren la misma hora.
 */
export function safeZone(timeZone?: string | null): string {
  if (!timeZone) return "America/Bogota";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "America/Bogota";
  }
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Año, mes, día, hora y minuto en la zona dada, solo como números (iguales en todo navegador). */
function partsIn(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour") % 24, min: get("minute") };
}

/**
 * Hora en 12 horas como se dice en Colombia ("9:05 a. m."). Se arma a mano: el
 * formato de Safari y el del servidor no coinciden ("p.m." / "p. m.") y eso
 * rompe la hidratación.
 */
export function clockTime(date: Date, timeZone?: string | null): string {
  const { h, min } = partsIn(date, safeZone(timeZone));
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(min).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}

/**
 * Fecha relativa en español ("Hoy, 2:05 p. m.", "Hace 3 días"). `timeZone` es la
 * del comercio: en el servidor la zona por defecto suele ser UTC.
 */
export function relativeDate(
  date: Date | null,
  now = new Date(),
  timeZone?: string | null,
): string {
  if (!date) return "—";
  const tz = safeZone(timeZone);
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60_000);
  const days = Math.floor(diff / 86_400_000);
  const day = (d: Date) => {
    const p = partsIn(d, tz);
    return `${p.y}-${p.m}-${p.d}`;
  };
  const yesterday = new Date(now.getTime() - 86_400_000);

  if (minutes < 1) return "Ahora mismo";
  if (minutes < 60) return `Hace ${minutes} min`;
  if (day(date) === day(now)) return `Hoy, ${clockTime(date, tz)}`;
  if (day(date) === day(yesterday)) return `Ayer, ${clockTime(date, tz)}`;
  if (days < 7) return `Hace ${days} día${days !== 1 ? "s" : ""}`;
  if (days < 30)
    return `Hace ${Math.floor(days / 7)} semana${days >= 14 ? "s" : ""}`;
  return shortDate(date, tz);
}

/** Debe coincidir con UNDO_WINDOW_MS en customer.actions.ts. */
export const UNDO_WINDOW_MS = 10 * 60_000;

/** Los que vinieron hace poco, primero: en la caja suele ser alguien habitual. */
export function sortByRecentActivity<
  T extends { membership: { lastActivityAt: Date | null; joinedAt: Date } },
>(list: T[]): T[] {
  const at = (c: T) =>
    (c.membership.lastActivityAt ?? c.membership.joinedAt).getTime();
  return [...list].sort((a, b) => at(b) - at(a));
}

/**
 * Qué parte del teléfono ya formateado ("300 123 4549") marcar para lo
 * buscado, en posiciones de ese texto. Hasta 4 dígitos se busca en los
 * últimos 4 (preferido al final); con más, en todo el número mostrado.
 */
export function phoneMarkRange(
  display: string,
  query: string | null,
): [number, number] | null {
  if (!query) return null;
  const positions: number[] = [];
  for (let i = 0; i < display.length; i++) {
    if (/\d/.test(display[i]!)) positions.push(i);
  }
  const digits = positions.map((i) => display[i]).join("");
  let at: number;
  if (query.length <= SUFFIX_DIGITS) {
    const tail = digits.slice(-SUFFIX_DIGITS);
    const inTail = tail.endsWith(query)
      ? tail.length - query.length
      : tail.indexOf(query);
    at = inTail < 0 ? -1 : digits.length - tail.length + inTail;
  } else {
    at = digits.indexOf(query);
  }
  if (at < 0) return null;
  return [positions[at]!, positions[at + query.length - 1]! + 1];
}
