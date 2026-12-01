import { startSnow } from './snow.js';

// Pantalla de entrada. Monita pasa directo al calendario (sin contraseña).
// Bambi pide contraseña y entra al panel de edición. La contraseña se verifica
// siempre en el servidor: esta pantalla solo es la puerta de entrada.

const $ = (id) => document.getElementById(id);
const bambiBtn = $('bambi-btn');
const form = $('bambi-form');
const password = $('password');
const enterBtn = $('enter-btn');
const errorEl = $('gate-error');

startSnow($('snow'));

async function api(url, body) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* sin cuerpo */ }
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  return data;
}

bambiBtn.addEventListener('click', async () => {
  errorEl.textContent = '';
  // Si ya inició sesión antes en este dispositivo, entra directo.
  try {
    const session = await api('/api/admin/session');
    if (!session.enabled) {
      form.hidden = false;
      errorEl.textContent = 'Falta configurar la contraseña en el servidor (ADMIN_PASSWORD).';
      return;
    }
    if (session.authenticated) {
      location.href = '/admin';
      return;
    }
  } catch { /* se pedirá la contraseña igual */ }

  form.hidden = false;
  bambiBtn.setAttribute('aria-expanded', 'true');
  password.focus();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorEl.textContent = '';
  enterBtn.disabled = true;
  try {
    await api('/api/admin/login', { password: password.value });
    password.value = '';
    location.href = '/admin';
  } catch (err) {
    errorEl.textContent = err.message;
    password.select();
  } finally {
    enterBtn.disabled = false;
  }
});
