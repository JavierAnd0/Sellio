// Fechas del inicio del panel, en la zona horaria del comercio (no la del servidor).

const DEFAULT_TZ = 'America/Bogota';

function safeTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return timeZone;
  } catch {
    return DEFAULT_TZ;
  }
}

/** Medianoche de hoy en `timeZone`, como instante UTC. */
export function startOfDayIn(timeZone: string | null | undefined, now = new Date()): Date {
  const tz = safeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);

  // Diferencia entre la hora local de pared y UTC en este instante.
  const wallAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  const offsetMs = wallAsUtc - Math.floor(now.getTime() / 1000) * 1000;

  return new Date(Date.UTC(get('year'), get('month') - 1, get('day')) - offsetMs);
}

/** "Martes 25 de noviembre" en la zona del comercio. */
export function todayLabel(timeZone: string | null | undefined, now = new Date()): string {
  const label = new Intl.DateTimeFormat('es-CO', {
    timeZone: safeTimeZone(timeZone),
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);
  return label.charAt(0).toUpperCase() + label.slice(1).replace(',', '');
}
