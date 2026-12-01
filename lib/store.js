import fs from 'node:fs';
import path from 'node:path';
import { HttpError } from './http.js';
import { DAY_COUNT } from './time.js';
import { DECORS, MAX_MEDIA_PER_DAY } from './validate.js';

const FILE_NAME = 'calendario.json';

export function emptyDay(day) {
  return {
    day,
    title: '',
    description: '',
    message: '',
    surprise: '',
    activity: '',
    links: [],
    decor: DECORS[(day - 1) % DECORS.length],
    media: [],
    updatedAt: null,
  };
}

// Garantiza que existan siempre los 24 días, aunque el archivo sea antiguo o incompleto.
function normalize(parsed) {
  const stored = Array.isArray(parsed?.days) ? parsed.days : [];
  const days = [];
  for (let n = 1; n <= DAY_COUNT; n++) {
    const current = stored.find((d) => d?.day === n) ?? {};
    days.push({
      ...emptyDay(n),
      ...current,
      day: n,
      links: Array.isArray(current.links) ? current.links : [],
      media: Array.isArray(current.media) ? current.media : [],
    });
  }
  return { version: 1, days };
}

function findInData(data, id) {
  for (const day of data.days) {
    const item = day.media.find((m) => m.id === id);
    if (item) return { day, item };
  }
  return null;
}

// Persistencia en un archivo JSON. Cada escritura va a un archivo temporal
// y luego se renombra, así un corte de luz no deja el archivo a medias.
export class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.file = path.join(dataDir, FILE_NAME);
    this.mediaDir = path.join(dataDir, 'media');
    this.data = null;
    this.queue = Promise.resolve();
  }

  async init() {
    await fs.promises.mkdir(this.mediaDir, { recursive: true });
    let raw = null;
    try {
      raw = await fs.promises.readFile(this.file, 'utf8');
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }

    if (raw === null) {
      this.data = normalize({ days: [] });
      await this.#write();
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(
        `El archivo ${this.file} está dañado. El servidor no se inicia para no perder datos; restaura una copia.`
      );
    }
    this.data = normalize(parsed);
  }

  listDays() {
    return structuredClone(this.data.days);
  }

  getDay(n) {
    return structuredClone(this.data.days[n - 1]);
  }

  findMedia(id) {
    const found = findInData(this.data, id);
    return found ? { day: found.day.day, item: structuredClone(found.item) } : null;
  }

  // Cambia solo el día indicado; los demás días no se tocan.
  updateDay(n, patch) {
    return this.#mutate((data) => {
      const day = data.days[n - 1];
      Object.assign(day, patch, { updatedAt: new Date().toISOString() });
      return structuredClone(day);
    });
  }

  addMedia(n, item) {
    return this.#mutate((data) => {
      const day = data.days[n - 1];
      if (day.media.length >= MAX_MEDIA_PER_DAY) {
        throw new HttpError(400, `Máximo ${MAX_MEDIA_PER_DAY} archivos por día`);
      }
      day.media.push(item);
      day.updatedAt = new Date().toISOString();
      return structuredClone(item);
    });
  }

  updateMediaCaption(id, caption) {
    return this.#mutate((data) => {
      const found = findInData(data, id);
      if (!found) throw new HttpError(404, 'Ese archivo ya no existe');
      found.item.caption = caption;
      found.day.updatedAt = new Date().toISOString();
      return structuredClone(found.item);
    });
  }

  removeMedia(id) {
    return this.#mutate((data) => {
      const found = findInData(data, id);
      if (!found) throw new HttpError(404, 'Ese archivo ya no existe');
      found.day.media = found.day.media.filter((m) => m.id !== id);
      found.day.updatedAt = new Date().toISOString();
      return structuredClone(found.item);
    });
  }

  reorderMedia(n, ids) {
    return this.#mutate((data) => {
      const day = data.days[n - 1];
      const current = day.media.map((m) => m.id);
      const valid =
        ids.length === current.length &&
        new Set(ids).size === ids.length &&
        ids.every((id) => current.includes(id));
      if (!valid) throw new HttpError(400, 'El orden no coincide con los archivos del día');
      day.media = ids.map((id) => day.media.find((m) => m.id === id));
      day.updatedAt = new Date().toISOString();
      return structuredClone(day.media);
    });
  }

  // Serializa las escrituras y revierte la memoria si el guardado falla.
  #mutate(fn) {
    const run = this.queue.then(async () => {
      const snapshot = structuredClone(this.data);
      try {
        const result = fn(this.data);
        await this.#write();
        return result;
      } catch (err) {
        this.data = snapshot;
        throw err;
      }
    });
    this.queue = run.catch(() => {});
    return run;
  }

  async #write() {
    await fs.promises.mkdir(this.dataDir, { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    const json = JSON.stringify(this.data, null, 2);
    const handle = await fs.promises.open(tmp, 'w');
    try {
      await handle.writeFile(json, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fs.promises.rename(tmp, this.file);
  }
}
