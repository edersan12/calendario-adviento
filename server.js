import http from 'node:http';
import { loadConfig } from './lib/config.js';
import { createApp } from './lib/app.js';

const config = loadConfig();
const handle = await createApp(config);

const server = http.createServer(handle);
server.requestTimeout = 30 * 60 * 1000; // margen para subir videos grandes desde el celular
server.headersTimeout = 60 * 1000;

server.listen(config.port, config.host, () => {
  console.log(`Calendario de Adviento listo en el puerto ${config.port}`);
  if (!config.adminPassword) {
    console.warn('AVISO: ADMIN_PASSWORD no está definido. El panel /admin estará desactivado.');
  }
  if (config.simulatedNow) {
    console.warn(`AVISO: fecha simulada activa (ADVENT_NOW=${config.simulatedNow}). Quítala antes de publicar.`);
  }
});
