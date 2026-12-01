import { HttpError } from './http.js';
import { DAY_COUNT } from './time.js';

// Decoraciones originales para cada casilla (no se usan personajes con copyright).
export const DECORS = ['regalo', 'bola', 'arbol', 'estrella', 'campana', 'baston', 'corazon', 'copo', 'muneco'];

export const MAX_MEDIA_PER_DAY = 40;
const MAX_LINKS = 12;

const LIMITS = {
  title: 120,
  description: 600,
  message: 4000,
  surprise: 1500,
  activity: 1500,
  linkLabel: 80,
  linkUrl: 500,
  caption: 300,
};

export function parseDayNumber(raw) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > DAY_COUNT) {
    throw new HttpError(404, 'Ese día no existe');
  }
  return n;
}

function cleanText(value, max, field) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new HttpError(400, `"${field}" debe ser texto`);
  const text = value.replace(/\0/g, '').replace(/\r\n?/g, '\n').trim();
  if (text.length > max) {
    throw new HttpError(400, `"${field}" supera el límite de ${max} caracteres`);
  }
  return text;
}

function cleanLinks(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HttpError(400, '"enlaces" debe ser una lista');
  if (value.length > MAX_LINKS) throw new HttpError(400, `Máximo ${MAX_LINKS} enlaces por día`);

  const links = [];
  value.forEach((item, i) => {
    const label = cleanText(item?.label, LIMITS.linkLabel, `nombre del enlace ${i + 1}`);
    let url = cleanText(item?.url, LIMITS.linkUrl, `dirección del enlace ${i + 1}`);
    if (!url) return; // fila vacía: se ignora

    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = `https://${url}`;
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      throw new HttpError(400, `El enlace ${i + 1} no es una dirección válida`);
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new HttpError(400, `El enlace ${i + 1} debe empezar por https://`);
    }
    links.push({ label: label || parsed.hostname, url: parsed.href });
  });
  return links;
}

// Solo acepta los campos editables de un día. Cualquier otro campo se ignora.
// Un campo que no viene en la petición conserva su valor actual.
export function cleanDayPatch(body, current = {}) {
  const pick = (key, clean) => (body[key] === undefined ? current[key] ?? clean(undefined) : clean(body[key]));

  const decor = pick('decor', (v) => (v === undefined ? 'regalo' : v));
  if (!DECORS.includes(decor)) throw new HttpError(400, 'Decoración no válida');

  return {
    title: pick('title', (v) => cleanText(v, LIMITS.title, 'título')),
    description: pick('description', (v) => cleanText(v, LIMITS.description, 'descripción')),
    message: pick('message', (v) => cleanText(v, LIMITS.message, 'mensaje')),
    surprise: pick('surprise', (v) => cleanText(v, LIMITS.surprise, 'sorpresa')),
    activity: pick('activity', (v) => cleanText(v, LIMITS.activity, 'actividad')),
    links: pick('links', cleanLinks),
    decor,
  };
}

export function cleanCaption(value) {
  return cleanText(value, LIMITS.caption, 'pie de foto');
}

export function cleanMediaOrder(value) {
  if (!Array.isArray(value) || !value.every((id) => typeof id === 'string')) {
    throw new HttpError(400, 'El orden de las fotos y videos no es válido');
  }
  return value;
}
