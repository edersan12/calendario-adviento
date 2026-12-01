// Nieve suave en un canvas. Se pausa cuando la pestaña no está visible
// y no se muestra si el teléfono pide reducir el movimiento.
export function startSnow(canvas) {
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let width = 0;
  let height = 0;
  let flakes = [];
  let frameId = 0;

  function spawn(initial) {
    return {
      x: Math.random() * width,
      y: initial ? Math.random() * height : -12 * dpr,
      r: (Math.random() * 2 + 1) * dpr,
      vy: (Math.random() * 0.6 + 0.35) * dpr,
      drift: (Math.random() - 0.5) * 0.4 * dpr,
      phase: Math.random() * Math.PI * 2,
    };
  }

  function resize() {
    width = canvas.width = Math.round(window.innerWidth * dpr);
    height = canvas.height = Math.round(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    const count = reduceMotion ? 0 : Math.min(80, Math.round((window.innerWidth * window.innerHeight) / 16000));
    flakes = Array.from({ length: count }, () => spawn(true));
  }

  function frame() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (const f of flakes) {
      f.phase += 0.01;
      f.y += f.vy;
      f.x += f.drift + Math.sin(f.phase) * 0.3 * dpr;
      if (f.y > height + 12 * dpr || f.x < -12 * dpr || f.x > width + 12 * dpr) {
        Object.assign(f, spawn(false));
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    frameId = requestAnimationFrame(frame);
  }

  function start() {
    cancelAnimationFrame(frameId);
    if (!reduceMotion) frameId = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(frameId);
    else start();
  });
  start();
}
