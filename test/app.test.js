import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../lib/config.js';
import { createApp } from '../lib/app.js';
import { dayState } from '../lib/time.js';

const PASSWORD = 'clave-de-prueba-123';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

// Medianoche en Bogotá (UTC-5) como instante UTC.
const bogota = (y, m, d, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h + 5, mi);

let dataDir;
let nowMs;
let server;
let baseUrl;
let cookie = '';
let mediaId;

async function startServer() {
  const config = loadConfig({ DATA_DIR: dataDir, ADMIN_PASSWORD: PASSWORD, ADVENT_YEAR: '2026' });
  const handle = await createApp(config, { now: () => nowMs });
  const srv = http.createServer(handle);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  return { srv, url: `http://127.0.0.1:${srv.address().port}` };
}

async function call(pathname, { method = 'GET', json, body, headers = {}, withCookie = true, base } = {}) {
  const h = { ...headers };
  if (withCookie && cookie) h.Cookie = cookie;
  let payload = body;
  if (json !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(json);
  }
  const res = await fetch((base ?? baseUrl) + pathname, { method, headers: h, body: payload, redirect: 'manual' });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // respuesta que no es JSON
  }
  return { status: res.status, headers: res.headers, text, data };
}

before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'adviento-test-'));
  nowMs = bogota(2026, 11, 29, 22, 0);
  const started = await startServer();
  server = started.srv;
  baseUrl = started.url;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(dataDir, { recursive: true, force: true });
});

test('la fecha se calcula con la zona horaria de Bogotá', () => {
  assert.equal(dayState(2026, 1, bogota(2026, 11, 30, 23, 59)), 'locked');
  assert.equal(dayState(2026, 1, Date.UTC(2026, 11, 1, 4, 59, 59)), 'locked'); // 30 nov 23:59:59 en Bogotá
  assert.equal(dayState(2026, 1, Date.UTC(2026, 11, 1, 5, 0, 0)), 'today'); // 1 dic 00:00 en Bogotá
  assert.equal(dayState(2026, 2, bogota(2026, 12, 1)), 'locked');
  assert.equal(dayState(2026, 1, bogota(2026, 12, 3)), 'open');
  assert.equal(dayState(2026, 24, bogota(2026, 12, 24, 12)), 'today');
  assert.equal(dayState(2026, 24, bogota(2026, 12, 25)), 'open');
});

test('el panel de administración exige contraseña', async () => {
  assert.equal((await call('/api/admin/days', { withCookie: false })).status, 401);
  assert.equal((await call('/api/admin/login', { method: 'POST', json: { password: 'mala' }, withCookie: false })).status, 401);

  const ok = await call('/api/admin/login', { method: 'POST', json: { password: PASSWORD }, withCookie: false });
  assert.equal(ok.status, 200);
  cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.match(cookie, /^adv_admin=/);
  assert.equal((await call('/api/admin/days')).status, 200);
});

test('antes de diciembre las 24 puertas están bloqueadas y sin contenido', async () => {
  const cal = await call('/api/calendar', { withCookie: false });
  assert.equal(cal.status, 200);
  assert.equal(cal.data.days.length, 24);
  assert.ok(cal.data.days.every((d) => d.state === 'locked' && !('title' in d)));
  assert.equal(cal.data.today, null);
});

test('el administrador prepara el día 5 desde antes de diciembre', async () => {
  const put = await call('/api/admin/days/5', {
    method: 'PUT',
    json: {
      title: 'Para ti',
      description: 'Una pequeña sorpresa',
      message: 'Te quiero mucho',
      surprise: 'Chocolate caliente',
      activity: 'Ver las luces juntos',
      links: [
        { label: 'Nuestra canción', url: 'open.spotify.com/track/abc' },
        { label: '', url: '' },
      ],
      decor: 'corazon',
    },
  });
  assert.equal(put.status, 200);
  assert.equal(put.data.links.length, 1);
  assert.equal(put.data.links[0].url, 'https://open.spotify.com/track/abc');

  const untouched = await call('/api/admin/days/4');
  assert.equal(untouched.data.title, '');
});

test('el contenido de un día bloqueado nunca sale del servidor', async () => {
  const day = await call('/api/days/5', { withCookie: false });
  assert.equal(day.status, 403);
  assert.ok(!day.text.includes('Te quiero mucho'));

  const cal = await call('/api/calendar', { withCookie: false });
  assert.ok(!cal.text.includes('Te quiero mucho'));
  assert.ok(!cal.text.includes('Para ti'));

  assert.equal((await call('/api/days/25', { withCookie: false })).status, 404);
});

test('una foto de un día bloqueado no se ve sin ser administrador', async () => {
  const up = await call('/api/admin/days/5/media', {
    method: 'POST',
    headers: { 'Content-Type': 'image/png' },
    body: PNG,
  });
  assert.equal(up.status, 201);
  mediaId = up.data.id;

  assert.equal((await call(`/media/${mediaId}`, { withCookie: false })).status, 404);
  assert.equal((await call(`/media/${mediaId}`)).status, 200);
});

test('el día se desbloquea exactamente a medianoche de Bogotá', async () => {
  nowMs = bogota(2026, 12, 4, 23, 59);
  assert.equal((await call('/api/days/5', { withCookie: false })).status, 403);
  assert.equal((await call(`/media/${mediaId}`, { withCookie: false })).status, 404);

  nowMs = bogota(2026, 12, 5, 0, 0);
  const day = await call('/api/days/5', { withCookie: false });
  assert.equal(day.status, 200);
  assert.equal(day.data.message, 'Te quiero mucho');
  assert.equal(day.data.media.length, 1);

  const cal = await call('/api/calendar', { withCookie: false });
  assert.equal(cal.data.today, 5);
  assert.equal((await call(`/media/${mediaId}`, { withCookie: false })).status, 200);
});

test('los videos y fotos admiten peticiones por rangos (Safari)', async () => {
  const res = await fetch(`${baseUrl}/media/${mediaId}`, { headers: { Range: 'bytes=0-7' } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 0-7/${PNG.length}`);
  assert.equal((await res.arrayBuffer()).byteLength, 8);
});

test('los días anteriores se pueden consultar y los futuros siguen cerrados', async () => {
  assert.equal((await call('/api/days/4', { withCookie: false })).status, 200);
  assert.equal((await call('/api/days/6', { withCookie: false })).status, 403);
});

test('editar un día bloqueado no afecta a otros y se ve al abrirlo', async () => {
  nowMs = bogota(2026, 12, 2, 10, 0);
  const edit = await call('/api/admin/days/9', {
    method: 'PUT',
    json: { title: 'Día nueve editado', message: 'Mensaje nuevo' },
  });
  assert.equal(edit.status, 200);
  assert.equal((await call('/api/admin/days/10')).data.title, '');
  assert.equal((await call('/api/days/9', { withCookie: false })).status, 403);

  nowMs = bogota(2026, 12, 9, 0, 0);
  const opened = await call('/api/days/9', { withCookie: false });
  assert.equal(opened.data.title, 'Día nueve editado');
  assert.equal(opened.data.message, 'Mensaje nuevo');
});

test('se pueden cambiar el pie de foto y borrar archivos', async () => {
  // La sesión dura 7 días reales; el reloj de la prueba avanzó más que eso.
  const ok = await call('/api/admin/login', { method: 'POST', json: { password: PASSWORD }, withCookie: false });
  assert.equal(ok.status, 200);
  cookie = ok.headers.get('set-cookie').split(';')[0];

  const cap = await call(`/api/admin/media/${mediaId}`, {
    method: 'PATCH',
    json: { caption: 'Nuestro primer café' },
  });
  assert.equal(cap.data.caption, 'Nuestro primer café');

  const del = await call(`/api/admin/media/${mediaId}`, { method: 'DELETE' });
  assert.equal(del.status, 200);
  assert.equal((await call(`/media/${mediaId}`)).status, 404);
});

test('una petición parcial no borra los campos que no envía', async () => {
  const partial = await call('/api/admin/days/5', { method: 'PUT', json: { surprise: 'Nueva sorpresa' } });
  assert.equal(partial.status, 200);
  assert.equal(partial.data.surprise, 'Nueva sorpresa');
  assert.equal(partial.data.message, 'Te quiero mucho');
  assert.equal(partial.data.links.length, 1);
});

test('se rechazan enlaces peligrosos, decoraciones inválidas y textos excesivos', async () => {
  const badLink = await call('/api/admin/days/1', {
    method: 'PUT',
    json: { links: [{ label: 'x', url: 'javascript:alert(1)' }] },
  });
  assert.equal(badLink.status, 400);

  const badDecor = await call('/api/admin/days/1', { method: 'PUT', json: { decor: 'hack' } });
  assert.equal(badDecor.status, 400);

  const tooLong = await call('/api/admin/days/1', { method: 'PUT', json: { title: 'x'.repeat(500) } });
  assert.equal(tooLong.status, 400);
});

test('una petición desde otro sitio no puede cambiar nada', async () => {
  const res = await call('/api/admin/days/1', {
    method: 'PUT',
    json: { title: 'Hackeado' },
    headers: { Origin: 'https://otro-sitio.example' },
  });
  assert.equal(res.status, 403);
  assert.equal((await call('/api/admin/days/1')).data.title, '');
});

test('no se pueden leer archivos fuera de la carpeta public', async () => {
  const net = await import('node:net');
  for (const raw of ['/..%2fpackage.json', '/..%2flib%2fconfig.js', '/%2e%2e/package.json']) {
    const status = await new Promise((resolve, reject) => {
      const socket = net.connect(server.address().port, '127.0.0.1', () => {
        socket.write(`GET ${raw} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
      });
      let head = '';
      socket.on('data', (chunk) => (head += chunk.toString()));
      socket.on('end', () => resolve(Number(head.split(' ')[1])));
      socket.on('error', reject);
    });
    assert.equal(status, 404, raw);
  }
});

test('el contenido sobrevive a un reinicio del servidor', async () => {
  const { srv, url } = await startServer();
  try {
    const res = await call('/api/admin/days/5', { base: url });
    assert.equal(res.data.message, 'Te quiero mucho');
    assert.equal(res.data.links[0].url, 'https://open.spotify.com/track/abc');
  } finally {
    srv.closeAllConnections();
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('se bloquean los intentos repetidos de contraseña', async () => {
  let last;
  for (let i = 0; i < 6; i++) {
    last = await call('/api/admin/login', { method: 'POST', json: { password: `intento-${i}` }, withCookie: false });
  }
  assert.equal(last.status, 429);
});
