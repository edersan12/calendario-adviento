// Toda la lógica de fechas usa la zona horaria de Colombia (America/Bogota),
// nunca la hora del dispositivo de quien abre el calendario.

export const TIMEZONE = 'America/Bogota';
export const DAY_COUNT = 24;

const dateParts = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

const labelFormat = new Intl.DateTimeFormat('es-CO', {
  timeZone: TIMEZONE,
  dateStyle: 'full',
  timeStyle: 'short',
});

// Clave AAAAMMDD de la fecha calendario en Bogotá para un instante dado.
export function bogotaDateKey(epochMs) {
  const map = {};
  for (const part of dateParts.formatToParts(new Date(epochMs))) {
    map[part.type] = part.value;
  }
  return Number(map.year) * 10000 + Number(map.month) * 100 + Number(map.day);
}

// Un día se desbloquea a las 00:00 de Bogotá del 1 al 24 de diciembre.
export function unlockKey(year, day) {
  return year * 10000 + 1200 + day;
}

// 'locked' = aún no llega · 'today' = se abre hoy · 'open' = ya llegó
export function dayState(year, day, epochMs) {
  const today = bogotaDateKey(epochMs);
  const key = unlockKey(year, day);
  if (today < key) return 'locked';
  return today === key ? 'today' : 'open';
}

export function unlockText(day) {
  return `Se abre el ${day} de diciembre a medianoche (hora de Colombia)`;
}

export function bogotaLabel(epochMs) {
  return labelFormat.format(new Date(epochMs));
}
