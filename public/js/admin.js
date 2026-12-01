import { DECOR_LABELS } from './icons.js';

// Panel privado. Cada día se guarda por separado: cambiar uno no toca los demás.
// Se puede editar cualquier día en cualquier momento, aunque esté bloqueado para ella.

const $ = (id) => document.getElementById(id);
const els = {
  login: $('login'),
  loginForm: $('login-form'),
  password: $('password'),
  loginBtn: $('login-btn'),
  loginError: $('login-error'),
  setup: $('setup'),
  panel: $('panel'),
  serverinfo: $('serverinfo'),
  simulated: $('simulated'),
  logout: $('logout'),
  daylist: $('daylist'),
  editor: $('editor'),
  editorTitle: $('editor-title'),
  lockinfo: $('lockinfo'),
  viewDay: $('view-day'),
  title: $('f-title'),
  description: $('f-description'),
  decor: $('f-decor'),
  message: $('f-message'),
  surprise: $('f-surprise'),
  activity: $('f-activity'),
  links: $('links'),
  addLink: $('add-link'),
  media: $('media'),
  fileInput: $('file-input'),
  progress: $('progress'),
  progressBar: $('progress-bar'),
  progressText: $('progress-text'),
  dirty: $('dirty'),
  save: $('save'),
  toast: $('toast'),
};

const state = {
  server: null,
  days: [],
  selected: 1,
  baseline: '',
  busy: false,
  toastTimer: 0,
};

const EXT_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  m4v: 'video/x-m4v',
};

for (const [value, label] of Object.entries(DECOR_LABELS)) {
  els.decor.append(new Option(label, value));
}

init();

function init() {
  els.loginForm.addEventListener('submit', onLogin);
  els.logout.addEventListener('click', onLogout);
  els.editor.addEventListener('submit', (event) => {
    event.preventDefault();
    saveDay();
  });
  els.editor.addEventListener('input', () => updateDirty());
  els.editor.addEventListener('change', () => updateDirty());
  els.addLink.addEventListener('click', onAddLink);
  els.fileInput.addEventListener('change', () => uploadFiles(els.fileInput.files));
  window.addEventListener('beforeunload', (event) => {
    if (isDirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  boot();
}

// ---------- Comunicación con el servidor ----------

async function api(url, { method = 'GET', body } = {}) {
  const options = { method, cache: 'no-store', credentials: 'same-origin', headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(url, options);
  let data = null;
  try {
    data = await res.json();
  } catch {
    // respuesta sin cuerpo
  }
  if (!res.ok) {
    const error = new Error(data?.error || `Error ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return data;
}

async function boot() {
  try {
    const session = await api('/api/admin/session');
    if (!session.enabled) return show('setup');
    if (!session.authenticated) return show('login');
    await openPanel();
  } catch {
    show('login');
    els.loginError.textContent = 'No se pudo conectar con el servidor. Inténtalo de nuevo.';
  }
}

function show(section) {
  els.login.hidden = section !== 'login';
  els.setup.hidden = section !== 'setup';
  els.panel.hidden = section !== 'panel';
}

async function onLogin(event) {
  event.preventDefault();
  els.loginError.textContent = '';
  els.loginBtn.disabled = true;
  try {
    await api('/api/admin/login', { method: 'POST', body: { password: els.password.value } });
    els.password.value = '';
    await openPanel();
  } catch (err) {
    els.loginError.textContent = err.message;
    els.password.select();
  } finally {
    els.loginBtn.disabled = false;
  }
}

async function onLogout() {
  if (isDirty() && !confirm('Hay cambios sin guardar. ¿Salir de todos modos?')) return;
  await api('/api/admin/logout', { method: 'POST', body: {} }).catch(() => {});
  state.baseline = '';
  els.password.focus();
  show('login');
}

async function openPanel() {
  show('panel');
  await loadDays();
}

async function loadDays() {
  const data = await api('/api/admin/days');
  state.server = data.server;
  state.days = data.days;
  const today = state.days.find((d) => d.state === 'today');
  state.selected = today ? today.day : 1;
  renderServerInfo();
  renderDaylist();
  selectDay(state.selected, { force: true });
}

// ---------- Lista y selección de días ----------

const currentDay = () => state.days[state.selected - 1];

function hasContent(day) {
  return Boolean(
    day.title || day.description || day.message || day.surprise || day.activity || day.links.length || day.media.length
  );
}

function renderServerInfo() {
  els.serverinfo.textContent = `Hora de Colombia ahora: ${state.server.bogotaLabel} · Las puertas se abren a medianoche.`;
  els.simulated.hidden = !state.server.simulated;
}

function renderDaylist() {
  els.daylist.replaceChildren(
    ...state.days.map((day) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = [
        'dayBtn',
        day.state === 'locked' ? '' : 'dayBtn--open',
        day.state === 'today' ? 'dayBtn--today' : '',
        hasContent(day) ? 'dayBtn--filled' : '',
      ]
        .filter(Boolean)
        .join(' ');
      button.textContent = String(day.day);
      button.setAttribute('aria-current', day.day === state.selected ? 'true' : 'false');
      const stateText = day.state === 'locked' ? 'bloqueado' : day.state === 'today' ? 'se abre hoy' : 'abierto';
      button.setAttribute('aria-label', `Día ${day.day}, ${stateText}${hasContent(day) ? ', con contenido' : ''}`);
      button.addEventListener('click', () => selectDay(day.day));
      return button;
    })
  );
}

function selectDay(n, { force = false } = {}) {
  if (state.busy) return showToast('Espera a que termine la subida de archivos.', true);
  if (n !== state.selected && !force && isDirty()) {
    if (!confirm('Hay cambios sin guardar en este día. ¿Quieres descartarlos?')) return;
  }

  state.selected = n;
  const day = currentDay();
  renderDaylist();

  els.editorTitle.textContent = `Día ${n}${day.title ? ` · ${day.title}` : ''}`;
  els.lockinfo.textContent = lockText(day);
  els.lockinfo.classList.toggle('lockinfo--locked', day.state === 'locked');
  els.viewDay.href = `/calendario#dia-${n}`;

  fillForm(day);
  renderMedia(day.media);
}

function lockText(day) {
  if (day.state === 'locked') {
    return `Bloqueado: ${day.unlockText}. Puedes editarlo ahora; los cambios se verán cuando se abra.`;
  }
  if (day.state === 'today') return 'Se abre hoy. Ya puede verlo.';
  return 'Abierto. Puede volver a consultarlo cuando quiera.';
}

// ---------- Formulario de texto ----------

// Normaliza el formulario para comparar lo que hay en pantalla con lo guardado.
function snapshot(form) {
  return JSON.stringify({
    title: form.title.trim(),
    description: form.description.trim(),
    decor: form.decor,
    message: form.message.trim(),
    surprise: form.surprise.trim(),
    activity: form.activity.trim(),
    links: form.links
      .map((link) => ({ label: link.label.trim(), url: link.url.trim() }))
      .filter((link) => link.url),
  });
}

function readForm() {
  return {
    title: els.title.value,
    description: els.description.value,
    decor: els.decor.value,
    message: els.message.value,
    surprise: els.surprise.value,
    activity: els.activity.value,
    links: [...els.links.querySelectorAll('.row')].map((row) => ({
      label: row.querySelector('.link-label').value,
      url: row.querySelector('.link-url').value,
    })),
  };
}

function fillForm(day) {
  els.title.value = day.title ?? '';
  els.description.value = day.description ?? '';
  els.decor.value = day.decor;
  els.message.value = day.message ?? '';
  els.surprise.value = day.surprise ?? '';
  els.activity.value = day.activity ?? '';
  els.links.replaceChildren(...(day.links ?? []).map((link) => linkRow(link)));
  state.baseline = snapshot(readForm());
  updateDirty();
}

function isDirty() {
  return !els.panel.hidden && state.baseline !== '' && snapshot(readForm()) !== state.baseline;
}

function updateDirty(saved = false) {
  const dirty = isDirty();
  els.dirty.textContent = dirty ? 'Cambios sin guardar' : saved ? 'Todo guardado ✓' : '';
  els.dirty.classList.toggle('dirty--saved', !dirty && saved);
}

function linkRow(link = { label: '', url: '' }) {
  const row = document.createElement('div');
  row.className = 'row';

  const label = inputEl('link-label', 'Nombre (ej.: Nuestra canción)', link.label, 'text');
  const url = inputEl('link-url', 'https://…', link.url, 'url');
  url.setAttribute('inputmode', 'url');

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn btn--danger';
  remove.textContent = 'Quitar';
  remove.addEventListener('click', () => {
    row.remove();
    updateDirty();
  });

  row.append(label, url, remove);
  return row;
}

function inputEl(className, placeholder, value, type) {
  const input = document.createElement('input');
  input.type = type;
  input.className = className;
  input.placeholder = placeholder;
  input.value = value;
  input.autocapitalize = 'off';
  input.autocomplete = 'off';
  input.spellcheck = false;
  return input;
}

function onAddLink() {
  if (readForm().links.length >= 12) return showToast('Máximo 12 enlaces por día.', true);
  const row = linkRow();
  els.links.append(row);
  row.querySelector('.link-label').focus();
  updateDirty();
}

async function saveDay() {
  if (state.busy) return;
  const n = state.selected;
  const form = readForm();
  els.save.disabled = true;
  els.save.textContent = 'Guardando…';
  try {
    const updated = await api(`/api/admin/days/${n}`, { method: 'PUT', body: form });
    state.days[n - 1] = { ...updated, media: currentMediaOf(n) };
    state.baseline = snapshot(form);
    renderDaylist();
    els.editorTitle.textContent = `Día ${n}${updated.title ? ` · ${updated.title}` : ''}`;
    updateDirty(true);
    showToast('Día guardado. Todo está listo.');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    els.save.disabled = false;
    els.save.textContent = 'Guardar este día';
  }
}

// Al guardar el texto no se pierden las fotos que ya estaban cargadas.
function currentMediaOf(n) {
  return state.days[n - 1].media;
}

// ---------- Fotos y videos ----------

function renderMedia(items) {
  if (!items.length) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'Todavía no hay fotos ni videos en esta puerta.';
    els.media.replaceChildren(empty);
    return;
  }
  els.media.replaceChildren(...items.map((item, index) => mediaCard(item, index, items.length)));
}

function mediaCard(item, index, total) {
  const card = document.createElement('div');
  card.className = 'mediaItem';

  let thumb;
  if (item.kind === 'video') {
    thumb = document.createElement('video');
    thumb.setAttribute('playsinline', '');
    thumb.muted = true;
    thumb.preload = 'metadata';
    thumb.src = item.url;
  } else {
    thumb = document.createElement('img');
    thumb.loading = 'lazy';
    thumb.alt = '';
    thumb.src = item.url;
    thumb.addEventListener('error', () => {
      const placeholder = document.createElement('div');
      placeholder.className = 'mediaItem__thumb';
      placeholder.textContent = 'Vista previa no disponible';
      thumb.replaceWith(placeholder);
    });
  }
  thumb.className = 'mediaItem__thumb';

  const kind = document.createElement('span');
  kind.className = 'mediaItem__kind';
  kind.textContent = item.kind === 'video' ? 'Video' : 'Foto';

  const caption = document.createElement('input');
  caption.type = 'text';
  caption.value = item.caption ?? '';
  caption.placeholder = 'Pie de foto (opcional)';
  caption.maxLength = 300;
  caption.setAttribute('aria-label', 'Pie de foto');
  caption.addEventListener('change', () => saveCaption(item.id, caption.value));

  const actions = document.createElement('div');
  actions.className = 'mediaItem__actions';

  const up = iconButton('↑', 'Mover arriba', index === 0);
  up.addEventListener('click', () => moveMedia(index, index - 1));
  const down = iconButton('↓', 'Mover abajo', index === total - 1);
  down.addEventListener('click', () => moveMedia(index, index + 1));
  const del = iconButton('Eliminar', 'Eliminar archivo', false, 'iconbtn--danger');
  del.addEventListener('click', () => deleteMedia(item));

  actions.append(up, down, del);
  card.append(thumb, kind, caption, actions);
  return card;
}

function iconButton(text, label, disabled, extraClass = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `iconbtn ${extraClass}`.trim();
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.disabled = disabled;
  return button;
}

async function saveCaption(id, caption) {
  try {
    const item = await api(`/api/admin/media/${id}`, { method: 'PATCH', body: { caption } });
    for (const day of state.days) {
      const target = day.media.find((m) => m.id === id);
      if (target) target.caption = item.caption;
    }
    showToast('Pie de foto guardado.');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function moveMedia(from, to) {
  if (to < 0 || to >= currentDay().media.length) return;
  const day = currentDay();
  const ids = day.media.map((m) => m.id);
  [ids[from], ids[to]] = [ids[to], ids[from]];
  try {
    const data = await api(`/api/admin/days/${day.day}/media-order`, { method: 'PUT', body: { ids } });
    day.media = data.media;
    renderMedia(day.media);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteMedia(item) {
  if (!confirm('¿Eliminar este archivo? No se puede deshacer.')) return;
  try {
    await api(`/api/admin/media/${item.id}`, { method: 'DELETE' });
    const day = currentDay();
    day.media = day.media.filter((m) => m.id !== item.id);
    renderMedia(day.media);
    renderDaylist();
    showToast('Archivo eliminado.');
  } catch (err) {
    showToast(err.message, true);
  }
}

function mimeFor(file) {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop().toLowerCase();
  return EXT_MIME[ext] || 'application/octet-stream';
}

function uploadOne(day, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/admin/days/${day}/media`);
    xhr.setRequestHeader('Content-Type', mimeFor(file));
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    });
    xhr.addEventListener('load', () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // sin JSON
      }
      if (xhr.status === 201) resolve(data);
      else reject(new Error(data.error || `No se pudo subir "${file.name}" (error ${xhr.status}).`));
    });
    xhr.addEventListener('error', () => reject(new Error(`Se perdió la conexión al subir "${file.name}".`)));
    xhr.send(file);
  });
}

async function uploadFiles(fileList) {
  const files = [...fileList];
  els.fileInput.value = '';
  if (!files.length) return;

  const n = state.selected;
  state.busy = true;
  els.progress.hidden = false;
  let uploaded = 0;

  for (const [i, file] of files.entries()) {
    const prefix = `Subiendo ${i + 1} de ${files.length}: ${file.name}`;
    setProgress(0, prefix);
    try {
      const item = await uploadOne(n, file, (fraction) =>
        setProgress(fraction, `${prefix} (${Math.round(fraction * 100)}%)`)
      );
      // Se busca el día en cada paso: pudo haberse reemplazado al guardar el texto.
      state.days[n - 1].media.push(item);
      uploaded += 1;
    } catch (err) {
      showToast(err.message, true);
    }
  }

  state.busy = false;
  els.progress.hidden = true;
  if (uploaded) showToast(`${uploaded} archivo(s) subido(s).`);
  if (state.selected === n) renderMedia(state.days[n - 1].media);
  renderDaylist();
}

function setProgress(fraction, text) {
  els.progressBar.style.width = `${Math.round(fraction * 100)}%`;
  els.progressText.textContent = text;
}

// ---------- Avisos ----------

function showToast(message, error = false) {
  els.toast.textContent = message;
  els.toast.classList.toggle('toast--error', error);
  els.toast.classList.add('is-visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 3800);
}
