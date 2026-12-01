// Decoraciones originales (SVG propios). Los colores vienen de theme.css.

const SVG_OPEN = '<svg class="ico" viewBox="0 0 48 48" aria-hidden="true" focusable="false">';
const SVG_CLOSE = '</svg>';

const ICONS = {
  regalo: `
    <rect class="r" x="8" y="20" width="32" height="22" rx="3"/>
    <rect class="d" x="8" y="14" width="32" height="8" rx="2"/>
    <rect class="d" x="22" y="14" width="4" height="28"/>
    <path class="d" d="M24 14c-2-6-9-8-10-3-1 4 6 4 10 3zm0 0c2-6 9-8 10-3 1 4-6 4-10 3z"/>`,

  bola: `
    <rect class="d" x="21" y="3" width="6" height="7" rx="2"/>
    <circle class="r" cx="24" cy="28" r="16"/>
    <ellipse class="w" cx="17" cy="22" rx="3" ry="5" transform="rotate(-25 17 22)" opacity="0.55"/>
    <rect class="d" x="19" y="9" width="10" height="4" rx="1.5"/>`,

  arbol: `
    <polygon class="g" points="24,8 36,24 30,24 41,38 7,38 18,24 12,24"/>
    <rect class="b" x="21" y="38" width="6" height="7" rx="1"/>
    <circle class="d" cx="24" cy="5" r="3"/>
    <circle class="r" cx="19" cy="30" r="2"/>
    <circle class="d" cx="29" cy="31" r="2"/>
    <circle class="r" cx="24" cy="19" r="1.8"/>`,

  estrella: `
    <polygon class="d" points="24,3 29.6,16.4 44,17.4 33,27 36.4,41.2 24,33.6 11.6,41.2 15,27 4,17.4 18.4,16.4"/>`,

  campana: `
    <path class="d" d="M24 6c-1.2 0-2.2.9-2.3 2.1C15.6 10.1 12 16.2 12 24v9l-4.5 5.2c-.7.8-.1 2 1 2h31c1.1 0 1.7-1.2 1-2L36 33v-9c0-7.8-3.6-13.9-9.7-15.9C26.2 6.9 25.2 6 24 6z"/>
    <circle class="r" cx="24" cy="39.5" r="3"/>`,

  baston: `
    <path d="M18 44V20a6 6 0 0 1 12 0" fill="none" stroke="#fffdf8" stroke-width="8" stroke-linecap="round"/>
    <path d="M18 44V20a6 6 0 0 1 12 0" fill="none" stroke="#c8373c" stroke-width="8" stroke-dasharray="4 5"/>`,

  corazon: `
    <path class="p" d="M24 42 8.6 27.1C2.4 21.1 5.2 9.5 14.6 8.2c4.2-.6 7.9 1.8 9.4 5.2 1.5-3.4 5.2-5.8 9.4-5.2 9.4 1.3 12.2 12.9 6 18.9z"/>`,

  copo: `
    <g class="si" stroke-width="3" stroke-linecap="round">
      <path d="M24 4v40M7.4 14l33.2 20M40.6 14 7.4 34"/>
      <path d="M19 8l5 4 5-4M19 40l5-4 5 4"/>
    </g>`,

  muneco: `
    <circle class="w" cx="24" cy="35" r="10"/>
    <circle class="w" cx="24" cy="22" r="7.5"/>
    <rect class="r" x="16.5" y="9" width="15" height="4.5" rx="2.2"/>
    <rect class="r" x="19" y="1.5" width="10" height="9" rx="2"/>
    <circle class="k" cx="21.2" cy="21" r="1.1"/>
    <circle class="k" cx="26.8" cy="21" r="1.1"/>
    <path class="d" d="M24 23l5 1.6-5 1.4z"/>
    <circle class="k" cx="24" cy="29" r="1"/>
    <circle class="k" cx="24" cy="34" r="1"/>`,
};

export const DECOR_LABELS = {
  regalo: 'Regalo',
  bola: 'Esfera navideña',
  arbol: 'Árbol',
  estrella: 'Estrella',
  campana: 'Campana',
  baston: 'Bastón de caramelo',
  corazon: 'Corazón',
  copo: 'Copo de nieve',
  muneco: 'Muñeco de nieve',
};

export function decorSvg(name) {
  return SVG_OPEN + (ICONS[name] ?? ICONS.regalo) + SVG_CLOSE;
}

export const LOCK_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/>' +
  '<path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
  '</svg>';

const ACCENTS = ['#c8373c', '#2f6b53', '#d6a84f', '#e58fa3', '#6fb7d6', '#8a5a3c'];

export function accentFor(day) {
  return ACCENTS[(day - 1) % ACCENTS.length];
}
