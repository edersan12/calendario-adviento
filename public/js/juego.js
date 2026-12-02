// Juego del día 2: dos preguntas y un rompecabezas.
// Para cambiar textos, respuestas, fotos o el tiempo del rompecabezas,
// edita solo el bloque RONDAS de aquí abajo.

export const DIA_DEL_JUEGO = 2;
const CLAVE_GANADO = 'adviento:juego-dia-2:ganado';

const RONDAS = [
  {
    tipo: 'pregunta',
    foto: '/img/juego/foto-oso.jpg',
    pregunta: '¿Qué galleta prefiere Valentina?',
    opciones: [
      { texto: 'Chocolate', emoji: '🍫' },
      { texto: 'Vainilla', emoji: '🍦' },
    ],
    correcta: 0,
  },
  {
    tipo: 'pregunta',
    foto: '/img/juego/foto-almuerzo.jpg',
    pregunta: '¿Qué tipo de flor le gusta a Valentina?',
    opciones: [
      { texto: 'Rosas', emoji: '🌹' },
      { texto: 'Girasoles', emoji: '🌻' },
      { texto: 'Lirios', emoji: '💐' },
      { texto: 'Tulipanes', emoji: '🌷' },
    ],
    correcta: 2,
  },
  {
    tipo: 'rompecabezas',
    foto: '/img/juego/foto-cafe.jpg',
    proporcion: '848 / 636',
    columnas: 3,
    filas: 3,
    segundos: 120,
  },
];

const TEXTO_FALLO = 'No podrás alcanzar tu poema del día dos 💔';

export function juegoGanado() {
  try {
    return localStorage.getItem(CLAVE_GANADO) === '1';
  } catch {
    return false;
  }
}

function recordarVictoria() {
  try {
    localStorage.setItem(CLAVE_GANADO, '1');
  } catch {
    // sin almacenamiento: tendrá que volver a jugar
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Monta el juego dentro de `contenedor`. Devuelve una función para detenerlo.
export function montarJuego(contenedor, { alGanar }) {
  let temporizador = 0;
  let activo = true;

  function detener() {
    activo = false;
    clearInterval(temporizador);
  }

  function mostrar(...nodos) {
    clearInterval(temporizador);
    const caja = el('section', 'game');
    caja.append(...nodos);
    contenedor.replaceChildren(caja);
    return caja;
  }

  function progreso(indice) {
    const fila = el('div', 'game__steps');
    fila.setAttribute('aria-label', `Prueba ${indice + 1} de ${RONDAS.length}`);
    RONDAS.forEach((_, i) => {
      const punto = el('span', 'game__dot');
      if (i < indice) punto.classList.add('is-done');
      if (i === indice) punto.classList.add('is-now');
      fila.append(punto);
    });
    return fila;
  }

  function inicio() {
    const boton = el('button', 'btn btn--primary', 'Empezar a jugar');
    boton.type = 'button';
    boton.addEventListener('click', () => ronda(0));
    mostrar(
      el('p', 'game__lead', 'Para abrir tu poema del día dos tienes que superar tres pruebas.'),
      el('p', 'game__hint', 'Dos preguntas y un rompecabezas. Si fallas, tendrás que empezar de nuevo.'),
      boton,
    );
  }

  function fallo() {
    const reintentar = el('button', 'btn btn--primary', 'Intentar de nuevo');
    reintentar.type = 'button';
    reintentar.addEventListener('click', () => ronda(0));
    mostrar(el('p', 'game__fail', TEXTO_FALLO), reintentar);
  }

  function victoria() {
    recordarVictoria();
    const ver = el('button', 'btn btn--primary', 'Ver mi poema 💌');
    ver.type = 'button';
    ver.addEventListener('click', () => alGanar());
    mostrar(
      el('p', 'game__win', '¡Lo lograste! 🎉'),
      el('p', 'game__hint', 'Superaste las tres pruebas. Tu poema ya está listo.'),
      ver,
    );
  }

  function ronda(indice) {
    if (!activo) return;
    if (indice >= RONDAS.length) return victoria();
    const datos = RONDAS[indice];
    if (datos.tipo === 'pregunta') preguntar(indice, datos);
    else rompecabezas(indice, datos);
  }

  function preguntar(indice, datos) {
    const foto = el('img', 'game__photo');
    foto.src = datos.foto;
    foto.alt = '';

    const lista = el('div', 'game__options');
    datos.opciones.forEach((opcion, i) => {
      const boton = el('button', 'game__option');
      boton.type = 'button';
      boton.append(el('span', 'game__emoji', opcion.emoji), el('span', '', opcion.texto));
      boton.addEventListener('click', () => {
        lista.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        if (i === datos.correcta) {
          boton.classList.add('is-right');
          setTimeout(() => ronda(indice + 1), 650);
        } else {
          boton.classList.add('is-wrong');
          setTimeout(fallo, 650);
        }
      });
      lista.append(boton);
    });

    mostrar(progreso(indice), foto, el('p', 'game__question', datos.pregunta), lista);
  }

  function rompecabezas(indice, datos) {
    const { columnas, filas } = datos;
    const total = columnas * filas;

    // orden[posición] = número de pieza; se mezcla hasta que no esté resuelto
    let orden = Array.from({ length: total }, (_, i) => i);
    do {
      for (let i = total - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [orden[i], orden[j]] = [orden[j], orden[i]];
      }
    } while (orden.every((pieza, pos) => pieza === pos));

    let elegida = -1;
    let restante = datos.segundos;
    let terminado = false;

    const tablero = el('div', 'puzzle');
    tablero.style.aspectRatio = datos.proporcion;
    tablero.style.gridTemplateColumns = `repeat(${columnas}, 1fr)`;
    tablero.style.gridTemplateRows = `repeat(${filas}, 1fr)`;

    const reloj = el('p', 'game__timer');
    const pintarReloj = () => {
      reloj.textContent = `⏱ ${restante}s`;
      reloj.classList.toggle('is-low', restante <= 20);
    };

    function pintar() {
      tablero.replaceChildren();
      orden.forEach((pieza, pos) => {
        const boton = el('button', 'puzzle__piece');
        boton.type = 'button';
        boton.setAttribute('aria-label', `Pieza en la posición ${pos + 1}`);
        const col = pieza % columnas;
        const fil = Math.floor(pieza / columnas);
        boton.style.backgroundImage = `url("${datos.foto}")`;
        boton.style.backgroundSize = `${columnas * 100}% ${filas * 100}%`;
        boton.style.backgroundPosition = `${(col / (columnas - 1)) * 100}% ${(fil / (filas - 1)) * 100}%`;
        if (pos === elegida) boton.classList.add('is-picked');
        boton.addEventListener('click', () => tocar(pos));
        tablero.append(boton);
      });
    }

    function tocar(pos) {
      if (terminado) return;
      if (elegida === -1) {
        elegida = pos;
      } else {
        if (elegida !== pos) [orden[elegida], orden[pos]] = [orden[pos], orden[elegida]];
        elegida = -1;
      }
      pintar();
      if (orden.every((pieza, p) => pieza === p)) {
        terminado = true;
        clearInterval(temporizador);
        tablero.classList.add('is-solved');
        setTimeout(() => ronda(indice + 1), 1100);
      }
    }

    const modelo = el('img', 'puzzle__preview');
    modelo.src = datos.foto;
    modelo.alt = 'Así debe quedar';

    const pie = el('div', 'puzzle__footer');
    pie.append(reloj, el('span', 'puzzle__tip', 'Toca dos piezas para cambiarlas de lugar'), modelo);

    mostrar(progreso(indice), el('p', 'game__question', 'Arma el rompecabezas antes de que se acabe el tiempo'), tablero, pie);
    pintarReloj();
    pintar();

    temporizador = setInterval(() => {
      if (!activo || !contenedor.isConnected) return clearInterval(temporizador);
      restante -= 1;
      pintarReloj();
      if (restante <= 0 && !terminado) {
        terminado = true;
        clearInterval(temporizador);
        fallo();
      }
    }, 1000);
  }

  inicio();
  return detener;
}
