import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HttpError, parseCookies } from './http.js';

const COOKIE = 'adv_admin';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const FAIL_WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

const sha256 = (text) => crypto.createHash('sha256').update(String(text), 'utf8').digest();

// Clave para firmar las sesiones. Si no hay SESSION_SECRET, se crea una sola vez en la carpeta de datos.
export async function loadSecret(config) {
  if (config.sessionSecret) return Buffer.from(config.sessionSecret, 'utf8');

  const file = path.join(config.dataDir, 'secret.key');
  try {
    return Buffer.from((await fs.promises.readFile(file, 'utf8')).trim(), 'hex');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  const secret = crypto.randomBytes(32);
  await fs.promises.mkdir(config.dataDir, { recursive: true });
  await fs.promises.writeFile(file, secret.toString('hex'), { mode: 0o600, flag: 'wx' });
  return secret;
}

export function createAuth({ password, secret, secure, now }) {
  const enabled = Boolean(password);
  const passwordHash = enabled ? sha256(password) : null;
  const failures = new Map();

  const sign = (payload) => crypto.createHmac('sha256', secret).update(payload).digest('base64url');

  function issueToken(nowMs) {
    const payload = `${nowMs + SESSION_MS}.${crypto.randomBytes(8).toString('hex')}`;
    return `${payload}.${sign(payload)}`;
  }

  function verifyToken(token, nowMs) {
    if (!token) return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = `${parts[0]}.${parts[1]}`;
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(parts[2]);
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return false;
    return Number(parts[0]) > nowMs;
  }

  function lockedFor(ip, nowMs) {
    const rec = failures.get(ip);
    if (!rec) return 0;
    if (rec.lockedUntil && rec.lockedUntil > nowMs) return rec.lockedUntil - nowMs;
    if (rec.lockedUntil || nowMs - rec.first > FAIL_WINDOW_MS) failures.delete(ip);
    return 0;
  }

  function registerFailure(ip, nowMs) {
    const rec = failures.get(ip) ?? { count: 0, first: nowMs, lockedUntil: 0 };
    if (nowMs - rec.first > FAIL_WINDOW_MS) {
      rec.count = 0;
      rec.first = nowMs;
    }
    rec.count += 1;
    if (rec.count >= MAX_FAILS) rec.lockedUntil = nowMs + LOCK_MS;
    failures.set(ip, rec);
  }

  return {
    enabled,

    isAdmin(req) {
      return enabled && verifyToken(parseCookies(req.headers.cookie)[COOKIE], now());
    },

    login(ip, candidate) {
      if (!enabled) {
        throw new HttpError(503, 'El panel no está configurado. Define la variable ADMIN_PASSWORD en el servidor.');
      }
      const nowMs = now();
      const wait = lockedFor(ip, nowMs);
      if (wait > 0) {
        throw new HttpError(429, `Demasiados intentos. Espera ${Math.ceil(wait / 60000)} minutos e inténtalo de nuevo.`);
      }
      const ok = crypto.timingSafeEqual(sha256(candidate ?? ''), passwordHash);
      if (!ok) {
        registerFailure(ip, nowMs);
        throw new HttpError(401, 'Contraseña incorrecta');
      }
      failures.delete(ip);
      return issueToken(nowMs);
    },

    sessionCookie(token) {
      return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MS / 1000}${secure ? '; Secure' : ''}`;
    },

    clearCookie() {
      return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
    },
  };
}
