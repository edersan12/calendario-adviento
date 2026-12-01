import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { HttpError } from './http.js';

// Solo se aceptan estos formatos. El nombre del archivo en disco lo genera el servidor.
export const ACCEPTED = {
  'image/jpeg': { ext: 'jpg', kind: 'image' },
  'image/jpg': { ext: 'jpg', kind: 'image' },
  'image/png': { ext: 'png', kind: 'image' },
  'image/webp': { ext: 'webp', kind: 'image' },
  'image/gif': { ext: 'gif', kind: 'image' },
  'image/heic': { ext: 'heic', kind: 'image' },
  'image/heif': { ext: 'heif', kind: 'image' },
  'video/mp4': { ext: 'mp4', kind: 'video' },
  'video/quicktime': { ext: 'mov', kind: 'video' },
  'video/webm': { ext: 'webm', kind: 'video' },
  'video/x-m4v': { ext: 'm4v', kind: 'video' },
};

// Recibe el archivo como cuerpo crudo (sin multipart) y lo escribe en disco
// por partes, sin cargarlo completo en memoria.
export async function saveUpload(req, { mediaDir, maxBytes }) {
  const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const spec = ACCEPTED[mime];
  if (!spec) {
    throw new HttpError(415, 'Formato no compatible. Usa JPG, PNG, WebP, HEIC, MP4, MOV o WebM.');
  }

  const declared = Number(req.headers['content-length'] || 0);
  if (declared > maxBytes) {
    throw new HttpError(413, 'El archivo supera el tamaño máximo permitido.');
  }

  const id = crypto.randomBytes(12).toString('hex');
  const file = `${id}.${spec.ext}`;
  const fullPath = path.join(mediaDir, file);

  let received = 0;
  const limiter = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      if (received > maxBytes) {
        callback(new HttpError(413, 'El archivo supera el tamaño máximo permitido.'));
      } else {
        callback(null, chunk);
      }
    },
  });

  try {
    await pipeline(req, limiter, fs.createWriteStream(fullPath, { flags: 'wx' }));
  } catch (err) {
    await removeMediaFile(mediaDir, file);
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'No se pudo guardar el archivo.');
  }

  if (received === 0) {
    await removeMediaFile(mediaDir, file);
    throw new HttpError(400, 'El archivo está vacío.');
  }

  return { id, kind: spec.kind, mime, file, size: received };
}

export async function removeMediaFile(mediaDir, file) {
  await fs.promises.rm(path.join(mediaDir, file), { force: true });
}

function streamTo(res, stream) {
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

// Sirve fotos y videos con soporte de rangos (necesario para que Safari en iPhone reproduzca videos).
export async function serveMedia(req, res, filePath, mime) {
  let size;
  try {
    size = (await fs.promises.stat(filePath)).size;
  } catch {
    throw new HttpError(404, 'No encontrado');
  }

  const base = {
    'Content-Type': mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-cache',
  };
  const headOnly = req.method === 'HEAD';
  const range = req.headers.range;

  if (!range) {
    res.writeHead(200, { ...base, 'Content-Length': size });
    if (headOnly) return res.end();
    return streamTo(res, fs.createReadStream(filePath));
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
  if (!match || (match[1] === '' && match[2] === '')) {
    res.writeHead(416, { 'Content-Range': `bytes */${size}` });
    return res.end();
  }

  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }

  if (start >= size || start > end) {
    res.writeHead(416, { 'Content-Range': `bytes */${size}` });
    return res.end();
  }

  res.writeHead(206, {
    ...base,
    'Content-Range': `bytes ${start}-${end}/${size}`,
    'Content-Length': end - start + 1,
  });
  if (headOnly) return res.end();
  return streamTo(res, fs.createReadStream(filePath, { start, end }));
}
