import { accentFor, decorSvg, LOCK_SVG } from './icons.js';
import { startSnow } from './snow.js';
import { DIA_DEL_JUEGO, juegoGanado, montarJuego } from './juego.js';

// La app nunca decide si una puerta está abierta usando la hora del teléfono.
// Siempre pregunta al servidor, que usa la hora de Bogotá.

const $ = (id) => document.getElementById(id);
const grid = $('grid');
const statusEl = $('status');
const toastEl = $('toast');
const sheet = $('sheet');
const sheetCard = sheet.querySelector('.sheet__card');
const sheetNum = $('sheet-num');
const sheetTitle = $('sheet-title');
const sheetDesc = $('sheet-desc');
const sheetBody = $('sheet-body');
const sheetDeco = $('sheet-deco');

// Ilustraciones que acompañan cada puerta abierta (van rotando según el día).
const DECOR = [
  '/img/decor/pooh-luces.jpg',
  '/img/decor/snoopy-santa.png',
  '/img/decor/pooh-arbol.jpg',
  '/img/decor/snoopy-casita.jpg',
  '/img/decor/pooh-galletas.jpg',
];

let calendar = null;
let lastSignature = '';
let current = null; // { day, fromPush } cuando hay una puerta abierta
let lastFocus = null;
let stopGame = null; // detiene el juego del día 2 si se cierra la puerta
let toastTimer = 0;
let hideTimer = 0;

startSnow($('snow'));
setupCharacters();
init();

function init() {
  grid.addEventListener('click', onDoorClick);
  $('sheet-close').addEventListener('click', () => closeSheet());
  $('sheet-back').addEventListener('click', () => closeSheet());
  sheet.querySelector('.sheet__backdrop').addEventListener('click', () => closeSheet());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && current) closeSheet();
  });
  window.addEventListener('popstate', onPopState);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadCalendar({ silent: true });
  });
  setInterval(() => {
    if (!document.hidden) loadCalendar({ silent: true });
  }, 60_000);

  loadCalendar().then(openFromHash);
}

// ---------- Calendario ----------

async function loadCalendar({ silent = false } = {}) {
  try {
    const res = await fetch('/api/calendar', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    calendar = await res.json();
    renderStatus();
    const signature = JSON.stringify([calendar.today, calendar.days.map((d) => [d.day, d.state, d.title ?? ''])]);
    if (signature !== lastSignature) {
      lastSignature = signature;
      renderGrid();
    }
  } catch {
    if (!silent || !calendar) {
      statusEl.textContent = 'No pudimos cargar el calendario. Revisa tu conexión e inténtalo de nuevo.';
    }
  }
}

function renderGrid() {
  grid.replaceChildren();
  for (const info of calendar.days) {
    const locked = info.state === 'locked';
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.day = String(info.day);
    button.className = ['door', locked ? 'door--locked' : 'door--open', info.state === 'today' ? 'door--today' : '']
      .filter(Boolean)
      .join(' ');
    button.style.setProperty('--delay', `${(info.day - 1) * 30}ms`);
    button.style.setProperty('--accent', accentFor(info.day));

    const num = document.createElement('span');
    num.className = 'door__num';
    num.textContent = String(info.day);

    const icon = document.createElement('span');
    icon.className = 'door__icon';
    icon.innerHTML = decorSvg(info.decor);

    button.append(num, icon);

    if (info.state === 'today') {
      const badge = document.createElement('span');
      badge.className = 'door__badge';
      badge.textContent = '¡Hoy!';
      button.append(badge);
    }
    if (locked) {
      const lock = document.createElement('span');
      lock.className = 'door__lock';
      lock.innerHTML = LOCK_SVG;
      button.append(lock);
      button.setAttribute('aria-disabled', 'true');
      button.setAttribute('aria-label', `Día ${info.day}, cerrado. ${info.unlockText}.`);
    } else {
      button.setAttribute('aria-label', `Día ${info.day}: ${info.title}`);
    }
    grid.append(button);
  }
}

function renderStatus() {
  if (!calendar) return;
  const { today, opened, days } = calendar;
  statusEl.replaceChildren();

  if (today) {
    const big = document.createElement('span');
    big.className = 'status__big';
    big.textContent = `Hoy es el día ${today}. ¡Tu puerta te espera! ✨`;
    statusEl.append(big);
  } else if (opened === 0) {
    statusEl.textContent = 'Las puertas empiezan a abrirse el 1 de diciembre, a medianoche.';
  } else if (opened === days.length) {
    statusEl.textContent = '¡Todas las puertas están abiertas! 🎄';
  } else {
    statusEl.textContent = `Ya se abrieron ${opened} de ${days.length} puertas.`;
  }
}

function onDoorClick(event) {
  const button = event.target.closest('.door');
  if (!button) return;
  const day = Number(button.dataset.day);
  const info = calendar?.days.find((d) => d.day === day);
  if (!info) return;

  if (info.state === 'locked') {
    shake(button);
    showToast(`${info.unlockText}. ¡Paciencia! 🎁`);
    return;
  }
  openDay(day, { push: true, trigger: button });
}

function shake(button) {
  button.classList.remove('door--shake');
  void button.offsetWidth; // reinicia la animación
  button.classList.add('door--shake');
  button.addEventListener('animationend', () => button.classList.remove('door--shake'), { once: true });
}

// ---------- Puerta abierta ----------

async function openDay(day, { push = false, trigger = null } = {}) {
  if (current?.day === day) return;
  lastFocus = trigger ?? document.activeElement;
  if (push) history.pushState({ dia: day }, '', `#dia-${day}`);
  current = { day, fromPush: push };
  showSheet(day);

  try {
    const res = await fetch(`/api/days/${day}`, { cache: 'no-store' });
    if (current?.day !== day) return; // se cerró mientras cargaba

    if (res.status === 403) {
      const body = await res.json().catch(() => ({}));
      closeSheet();
      showToast(body.unlockText ? `${body.unlockText}. ¡Paciencia! 🎁` : 'Esta puerta todavía no se abre.');
      loadCalendar({ silent: true });
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    renderDay(await res.json());
  } catch {
    if (current?.day === day) {
      sheetBody.replaceChildren(textParagraph('No pudimos abrir esta puerta. Inténtalo de nuevo.', 'empty-note'));
    }
  }
}

function closeSheet({ fromPopstate = false } = {}) {
  if (!current) return;
  if (!fromPopstate && current.fromPush) {
    history.back(); // onPopState terminará de cerrar
    return;
  }
  if (!fromPopstate && location.hash.startsWith('#dia-')) {
    history.replaceState(null, '', location.pathname + location.search);
  }

  current = null;
  stopGame?.();
  stopGame = null;
  sheet.classList.remove('is-open');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!current) sheet.hidden = true;
  }, 320);

  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
}

function onPopState(event) {
  const day = event.state?.dia;
  if (day) openDay(day);
  else closeSheet({ fromPopstate: true });
}

function showSheet(day) {
  clearTimeout(hideTimer);
  stopGame?.();
  stopGame = null;
  sheetNum.textContent = `Día ${day}`;
  sheetDeco.src = DECOR[(day - 1) % DECOR.length];
  sheetDeco.hidden = false;
  sheetDeco.onerror = () => { sheetDeco.hidden = true; };
  sheetTitle.textContent = '';
  sheetDesc.textContent = '';
  sheetDesc.hidden = true;
  sheetBody.replaceChildren(textParagraph('Abriendo…', 'sheet__loading'));
  sheet.hidden = false;
  sheetCard.scrollTop = 0;
  requestAnimationFrame(() => {
    sheet.classList.add('is-open');
    $('sheet-close').focus({ preventScroll: true });
  });
}

function renderDay(day, { sinJuego = false } = {}) {
  sheetNum.textContent = `Día ${day.day}`;

  // El día 2 primero pide ganar el juego; después se muestra el contenido normal.
  if (day.day === DIA_DEL_JUEGO && !sinJuego && !juegoGanado()) {
    sheetTitle.textContent = 'El juego del día 2';
    sheetDesc.textContent = 'Gana las tres pruebas para abrir tu poema.';
    sheetDesc.hidden = false;
    const zona = document.createElement('div');
    sheetBody.replaceChildren(zona);
    stopGame?.();
    stopGame = montarJuego(zona, { alGanar: () => { stopGame = null; renderDay(day, { sinJuego: true }); } });
    sheetCard.scrollTop = 0;
    return;
  }

  sheetTitle.textContent = day.title;
  sheetDesc.textContent = day.description;
  sheetDesc.hidden = !day.description;

  const parts = [];
  if (day.message) parts.push(noteCard('Un mensaje para ti', day.message, 'note--message'));
  if (day.surprise) parts.push(noteCard('Sorpresa', day.surprise));
  if (day.activity) parts.push(noteCard('Actividad de hoy', day.activity));
  if (day.links.length) parts.push(linksBlock(day.links));
  if (day.media.length) parts.push(galleryBlock(day.media));
  if (!parts.length) parts.push(textParagraph('Pronto habrá más sorpresas en esta puerta. ❄️', 'empty-note'));

  parts.forEach((el, i) => el.style.setProperty('--delay', `${120 + i * 90}ms`));
  sheetBody.replaceChildren(...parts);
  sheetCard.scrollTop = 0;
}

function textParagraph(text, className) {
  const p = document.createElement('p');
  p.className = className;
  p.textContent = text;
  return p;
}

function noteCard(label, text, extraClass = '') {
  const card = document.createElement('section');
  card.className = `note ${extraClass}`.trim();
  const heading = document.createElement('h3');
  heading.textContent = label;
  const body = document.createElement('p');
  body.textContent = text;
  card.append(heading, body);
  return card;
}

function linksBlock(links) {
  const wrap = document.createElement('div');
  wrap.className = 'links';
  for (const link of links) {
    if (!/^https?:\/\//i.test(link.url)) continue;
    const a = document.createElement('a');
    a.className = 'linkbtn';
    a.href = link.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = `🔗 ${link.label}`;
    wrap.append(a);
  }
  return wrap;
}

function galleryBlock(items) {
  const gallery = document.createElement('div');
  gallery.className = 'gallery';

  for (const item of items) {
    const figure = document.createElement('figure');
    let media;

    if (item.kind === 'video') {
      figure.classList.add('is-video');
      media = document.createElement('video');
      media.setAttribute('controls', '');
      media.setAttribute('playsinline', '');
      media.preload = 'metadata';
      media.src = item.url;
    } else {
      media = document.createElement('img');
      media.loading = 'lazy';
      media.decoding = 'async';
      media.alt = item.caption || 'Foto';
      media.src = item.url;
      media.addEventListener('error', () => {
        media.replaceWith(textParagraph('Esta foto no se puede mostrar en este navegador.', 'empty-note'));
      });
    }
    figure.append(media);

    if (item.caption) {
      const caption = document.createElement('figcaption');
      caption.textContent = item.caption;
      figure.append(caption);
    }
    gallery.append(figure);
  }
  return gallery;
}

// Si la puerta viene en el enlace (#dia-5) se abre directamente, si ya está disponible.
function openFromHash() {
  const match = /^#dia-(\d+)$/.exec(location.hash);
  if (!match) return;
  const day = Number(match[1]);
  const info = calendar?.days.find((d) => d.day === day);
  if (info && info.state !== 'locked') {
    openDay(day);
  } else {
    history.replaceState(null, '', location.pathname + location.search);
  }
}

// ---------- Utilidades ----------

function showToast(message, { error = false } = {}) {
  toastEl.textContent = message;
  toastEl.classList.toggle('toast--error', error);
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 3800);
}

// Ilustraciones propias: si no existen los archivos, la sección simplemente no se muestra.
function setupCharacters() {
  document.querySelectorAll('.characters img').forEach((img) => {
    const remove = () => img.remove();
    img.addEventListener('error', remove);
    if (img.complete && img.naturalWidth === 0) remove();
  });
}
