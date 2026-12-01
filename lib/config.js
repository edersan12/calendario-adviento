import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function toInt(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// Lee la configuración desde variables de entorno.
export function loadConfig(env = process.env) {
  const isProd = env.NODE_ENV === 'production';
  const simulated = (env.ADVENT_NOW || '').trim();

  if (simulated && Number.isNaN(Date.parse(simulated))) {
    throw new Error('ADVENT_NOW debe ser una fecha válida, por ejemplo 2026-12-05T10:00:00-05:00');
  }

  return {
    root: ROOT,
    publicDir: path.join(ROOT, 'public'),
    port: toInt(env.PORT, 3000),
    host: env.HOST || '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR || path.join(ROOT, 'data')),
    year: toInt(env.ADVENT_YEAR, 2026),
    adminPassword: env.ADMIN_PASSWORD || '',
    sessionSecret: env.SESSION_SECRET || '',
    secureCookies: env.COOKIE_SECURE ? env.COOKIE_SECURE === '1' : isProd,
    trustProxy: env.TRUST_PROXY === '1',
    maxUploadBytes: toInt(env.MAX_UPLOAD_MB, 300) * 1024 * 1024,
    simulatedNow: simulated || null,
  };
}
