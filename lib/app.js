import path from 'node:path';
import { createAuth, loadSecret } from './auth.js';
import {
  HttpError,
  assertSameOrigin,
  clientIp,
  readJson,
  securityHeaders,
  sendJson,
  serveStatic,
} from './http.js';
import { TIMEZONE, bogotaLabel, dayState, unlockText } from './time.js';
import { Store } from './store.js';
import { removeMediaFile, saveUpload, serveMedia } from './media.js';
import { cleanCaption, cleanDayPatch, cleanMediaOrder, parseDayNumber } from './validate.js';

// Vista pública de un día. Solo se llama cuando el día ya está desbloqueado.
function contentView(day, nowMs, stateOf) {
  return {
    day: day.day,
    state: stateOf(day.day, nowMs),
    title: day.title || `Día ${day.day}`,
    description: day.description,
    message: day.message,
    surprise: day.surprise,
    activity: day.activity,
    links: day.links,
    media: day.media.map(mediaView),
  };
}

function mediaView(item) {
  return {
    id: item.id,
    kind: item.kind,
    mime: item.mime,
    caption: item.caption,
    size: item.size,
    url: `/media/${item.id}`,
  };
}

export async function createApp(config, { now } = {}) {
  const clock = config.simulatedNow ? () => Date.parse(config.simulatedNow) : now ?? (() => Date.now());
  const year = config.year;
  const store = new Store(config.dataDir);
  await store.init();

  const auth = createAuth({
    password: config.adminPassword,
    secret: await loadSecret(config),
    secure: config.secureCookies,
    now: clock,
  });

  const mediaDir = store.mediaDir;
  const stateOf = (day, nowMs) => dayState(year, day, nowMs);

  // Lo que ve la novia: sin texto, fotos ni videos de los días bloqueados.
  function calendarView(nowMs) {
    const days = store.listDays().map((d) => {
      const state = stateOf(d.day, nowMs);
      const base = { day: d.day, state, decor: d.decor };
      return state === 'locked'
        ? { ...base, unlockText: unlockText(d.day) }
        : { ...base, title: d.title || `Día ${d.day}` };
    });
    return {
      year,
      timezone: TIMEZONE,
      today: days.find((d) => d.state === 'today')?.day ?? null,
      opened: days.filter((d) => d.state !== 'locked').length,
      days,
    };
  }

  function adminDayView(day, nowMs) {
    const state = stateOf(day.day, nowMs);
    return {
      ...contentView(day, nowMs, stateOf),
      title: day.title,
      decor: day.decor,
      updatedAt: day.updatedAt,
      state,
      unlockText: state === 'locked' ? unlockText(day.day) : null,
    };
  }

  function serverInfo(nowMs) {
    return {
      nowIso: new Date(nowMs).toISOString(),
      bogotaLabel: bogotaLabel(nowMs),
      timezone: TIMEZONE,
      year,
      simulated: Boolean(config.simulatedNow),
    };
  }

  async function handleApi(req, res, url, nowMs) {
    const p = url.pathname;
    const method = req.method;

    if (p === '/api/calendar' && method === 'GET') {
      return sendJson(res, 200, calendarView(nowMs));
    }

    const publicDay = /^\/api\/days\/(\d+)$/.exec(p);
    if (publicDay && method === 'GET') {
      const n = parseDayNumber(publicDay[1]);
      if (stateOf(n, nowMs) === 'locked') {
        return sendJson(res, 403, {
          error: 'locked',
          message: 'Esta puerta todavía no se abre.',
          unlockText: unlockText(n),
        });
      }
      return sendJson(res, 200, contentView(store.getDay(n), nowMs, stateOf));
    }

    if (p.startsWith('/api/admin/')) return handleAdmin(req, res, url, nowMs);
    throw new HttpError(404, 'No encontrado');
  }

  async function handleAdmin(req, res, url, nowMs) {
    const p = url.pathname;
    const method = req.method;
    if (method !== 'GET' && method !== 'HEAD') assertSameOrigin(req);

    if (p === '/api/admin/session' && method === 'GET') {
      return sendJson(res, 200, { enabled: auth.enabled, authenticated: auth.isAdmin(req) });
    }

    if (p === '/api/admin/login' && method === 'POST') {
      const body = await readJson(req);
      const token = auth.login(clientIp(req, config.trustProxy), body.password);
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': auth.sessionCookie(token) });
    }

    if (p === '/api/admin/logout' && method === 'POST') {
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': auth.clearCookie() });
    }

    if (!auth.isAdmin(req)) throw new HttpError(401, 'Inicia sesión para continuar');

    if (p === '/api/admin/days' && method === 'GET') {
      return sendJson(res, 200, {
        server: serverInfo(nowMs),
        days: store.listDays().map((d) => adminDayView(d, nowMs)),
      });
    }

    let m = /^\/api\/admin\/days\/(\d+)$/.exec(p);
    if (m && method === 'GET') {
      return sendJson(res, 200, adminDayView(store.getDay(parseDayNumber(m[1])), nowMs));
    }
    if (m && method === 'PUT') {
      const n = parseDayNumber(m[1]);
      const patch = cleanDayPatch(await readJson(req), store.getDay(n));
      const updated = await store.updateDay(n, patch);
      return sendJson(res, 200, adminDayView(updated, nowMs));
    }

    m = /^\/api\/admin\/days\/(\d+)\/media$/.exec(p);
    if (m && method === 'POST') {
      const n = parseDayNumber(m[1]);
      const upload = await saveUpload(req, { mediaDir, maxBytes: config.maxUploadBytes });
      try {
        const item = await store.addMedia(n, {
          id: upload.id,
          kind: upload.kind,
          mime: upload.mime,
          file: upload.file,
          size: upload.size,
          caption: '',
          createdAt: new Date().toISOString(),
        });
        return sendJson(res, 201, mediaView(item));
      } catch (err) {
        await removeMediaFile(mediaDir, upload.file);
        throw err;
      }
    }

    m = /^\/api\/admin\/days\/(\d+)\/media-order$/.exec(p);
    if (m && method === 'PUT') {
      const n = parseDayNumber(m[1]);
      const ids = cleanMediaOrder((await readJson(req)).ids);
      const media = await store.reorderMedia(n, ids);
      return sendJson(res, 200, { media: media.map(mediaView) });
    }

    m = /^\/api\/admin\/media\/([a-f0-9]{24})$/.exec(p);
    if (m && method === 'PATCH') {
      const body = await readJson(req);
      const item = await store.updateMediaCaption(m[1], cleanCaption(body.caption));
      return sendJson(res, 200, mediaView(item));
    }
    if (m && method === 'DELETE') {
      const removed = await store.removeMedia(m[1]);
      await removeMediaFile(mediaDir, removed.file);
      return sendJson(res, 200, { ok: true });
    }

    throw new HttpError(404, 'No encontrado');
  }

  // Fotos y videos: solo si el día ya se abrió, o si quien pide es el administrador.
  async function handleMedia(req, res, url, nowMs) {
    const id = url.pathname.slice('/media/'.length);
    const found = /^[a-f0-9]{24}$/.test(id) ? store.findMedia(id) : null;
    const allowed = found && (auth.isAdmin(req) || stateOf(found.day, nowMs) !== 'locked');
    if (!allowed) throw new HttpError(404, 'No encontrado');
    return serveMedia(req, res, path.join(mediaDir, found.item.file), found.item.mime);
  }

  return async function handle(req, res) {
    securityHeaders(res);
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      const nowMs = clock();

      if (p === '/healthz') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end('ok');
      }
      if (p.startsWith('/api/')) return await handleApi(req, res, url, nowMs);
      if (p.startsWith('/media/')) return await handleMedia(req, res, url, nowMs);
      if (p === '/calendario' || p === '/calendario/') {
        return await serveStatic(req, res, config.publicDir, '/calendario.html');
      }
      if (p === '/admin' || p === '/admin/') {
        return await serveStatic(req, res, config.publicDir, '/admin.html');
      }
      return await serveStatic(req, res, config.publicDir, p);
    } catch (err) {
      sendError(req, res, err);
    }
  };
}

function sendError(req, res, err) {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const known = err instanceof HttpError;
  if (!known) console.error(err);
  const status = known ? err.status : 500;
  const message = known ? err.message : 'Ocurrió un error inesperado en el servidor.';

  if (req.url.startsWith('/api/')) {
    return sendJson(res, status, { error: message, ...(known ? err.extra : {}) });
  }
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}
