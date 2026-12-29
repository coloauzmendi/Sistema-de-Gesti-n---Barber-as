// Desplazamiento suave y pausado hacia una sección (el "smooth" del navegador es muy brusco).
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
let frame = 0;

export function scrollToElement(el, { offset = 68, duration } = {}) {
  if (!el) return;
  const target = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
  const start = window.scrollY;
  const distance = target - start;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  cancelAnimationFrame(frame);
  if (reduce || Math.abs(distance) < 2) {
    window.scrollTo(0, target);
    return;
  }
  // Más distancia, algo más de tiempo, siempre entre 0,7 y 1,4 s.
  const ms = duration ?? Math.min(1400, Math.max(700, Math.abs(distance) * 0.45));
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    window.scrollTo(0, start + distance * easeInOutCubic(t));
    if (t < 1) frame = requestAnimationFrame(step);
  };
  // Si la persona toca o usa la rueda, se corta la animación.
  const stop = () => cancelAnimationFrame(frame);
  window.addEventListener("wheel", stop, { once: true, passive: true });
  window.addEventListener("touchstart", stop, { once: true, passive: true });
  frame = requestAnimationFrame(step);
}

/** Manejador para <a href="#seccion">: evita el salto y desplaza suave. */
export function smoothScrollTo(e) {
  const href = e.currentTarget.getAttribute("href") || "";
  if (!href.startsWith("#") || href.startsWith("#/")) return;
  const el = document.getElementById(href.slice(1));
  if (!el) return;
  e.preventDefault();
  scrollToElement(el, { offset: href === "#inicio" ? 0 : 68 });
}
