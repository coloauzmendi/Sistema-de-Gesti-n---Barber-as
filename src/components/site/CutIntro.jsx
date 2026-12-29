import { useId, useLayoutEffect, useRef } from "react";

/**
 * Entrada de la portada: una tijera de barbero cruza cada línea del título y el texto
 * aparece detrás del corte. Los pelos que caen del corte se convierten en las letras
 * de la bajada: primero el renglón de arriba, después el de abajo.
 * La tijera y el borde del texto usan la misma duración y curva, así van juntos en
 * cualquier pantalla (los dos se mueven en % del ancho de la línea).
 */

/** Tijera de barbero de acero negro, apuntando a la derecha. */
export function Scissors() {
  const id = useId().replace(/:/g, "");
  const steel = `url(#s${id})`;
  const ring = `url(#r${id})`;
  return (
    <svg viewBox="0 0 146 64" className="scissors-svg" aria-hidden="true" focusable="false">
      <defs>
        {/* Acero: brillo arriba, casi negro abajo */}
        <linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="steel-hi" />
          <stop offset="0.38" className="steel-mid" />
          <stop offset="1" className="steel-lo" />
        </linearGradient>
        <linearGradient id={`r${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className="steel-hi" />
          <stop offset="0.5" className="steel-lo" />
          <stop offset="1" className="steel-mid" />
        </linearGradient>
      </defs>
      <g className="shear-hand">
        {/* Hoja de arriba + argolla de abajo (con el apoyadedo) */}
        <g className="blade blade-a">
          <path d="M54 26.6 C 82 25.2, 114 27.2, 143 31.7 L 62 34.4 Z" fill={steel} />
          <path d="M60 27 C 86 25.9, 114 27.6, 140 31.2" className="shear-shine" />
          <path d="M62 33 C 54 37, 47 41, 39 43.5" className="shear-arm" stroke={steel} />
          <ellipse cx="28" cy="46" rx="11.5" ry="8" transform="rotate(-14 28 46)" className="shear-ring" stroke={ring} />
          <ellipse cx="28" cy="45.2" rx="11.5" ry="8" transform="rotate(-14 28 46)" className="shear-ring-shine" />
          <path d="M19 51.5 Q 10 60, 3 57.5" className="shear-tang" stroke={steel} />
        </g>
        {/* Hoja de abajo + argolla de arriba */}
        <g className="blade blade-b">
          <path d="M54 37.4 C 82 38.8, 114 36.8, 143 32.3 L 62 29.6 Z" fill={steel} />
          <path d="M62 31 C 55 25, 49 21, 43 18.5" className="shear-arm" stroke={steel} />
          <ellipse cx="31" cy="15" rx="12.5" ry="8.5" transform="rotate(-8 31 15)" className="shear-ring" stroke={ring} />
          <ellipse cx="31" cy="14.2" rx="12.5" ry="8.5" transform="rotate(-8 31 15)" className="shear-ring-shine" />
        </g>
        {/* Tornillo */}
        <circle cx="62" cy="32" r="5.4" fill={steel} />
        <circle cx="62" cy="32" r="3.3" className="shear-screw" />
        <path d="M60 31.2 L64 32.8" className="shear-slot" />
      </g>
    </svg>
  );
}

// Pelitos sueltos que caen del corte (además de los que forman letras)
const STRANDS = Array.from({ length: 14 }, (_, i) => (i + 0.5) / 14);

/**
 * Una línea que se recorta al entrar.
 * at: cuándo empieza (ms), dur: cuánto tarda, reverse: de derecha a izquierda.
 */
export function CutLine({ children, at, dur, reverse = false, fall = 70, lineRef }) {
  const timing = { "--d": `${at}ms`, "--dur": `${dur}ms` };
  return (
    <span className="cut-line" ref={lineRef}>
      <span className={`cut-reveal ${reverse ? "is-rtl" : ""}`} style={timing}>
        {children}
      </span>
      <span className={`cut-track ${reverse ? "is-rtl" : ""}`} style={timing} aria-hidden="true">
        <Scissors />
      </span>
      {STRANDS.map((p, i) => {
        const x = reverse ? 1 - p : p;
        const when = at + dur * (0.1 + p * 0.8) + ((i * 37) % 90);
        return (
          <span
            key={p}
            className="strand"
            aria-hidden="true"
            style={{
              left: `${x * 100}%`,
              "--d": `${Math.round(when)}ms`,
              "--dx": `${((i * 13) % 7) * 4 - 12}px`,
              "--r": `${((i * 47) % 140) - 70}deg`,
              "--len": `${0.2 + ((i * 29) % 10) / 33}em`,
              "--fall": `${fall + ((i * 17) % 30)}px`,
            }}
          />
        );
      })}
    </span>
  );
}

/**
 * La bajada se arma con pelos: cada letra tiene su pelo, que cae desde el corte hasta
 * su lugar y ahí se convierte en la letra. El renglón de arriba sigue a la tijera
 * (derecha a izquierda); el de abajo cae después, también de derecha a izquierda.
 */
export function HairText({ lines, at, dur, trackRef }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const box = ref.current;
    const track = trackRef.current;
    if (!box || !track) return;
    const t = track.getBoundingClientRect();
    if (!t.width) return;
    const fromY = t.top + t.height * 0.6;
    const rows = [...box.querySelectorAll("[data-row]")];
    rows.forEach((row, ri) => {
      row.querySelectorAll(".hc").forEach((el) => {
        const r = el.getBoundingClientRect();
        const f = Math.min(1, Math.max(0, (r.left + r.width / 2 - t.left) / t.width));
        const fall = Math.max(30, r.top + r.height / 2 - fromY);
        // Todos los pelos se sueltan cuando la tijera pasa por encima; los del renglón de
        // abajo tienen más camino y caen más lento, así ese renglón se arma después.
        const start = at + dur * (0.06 + (1 - f) * 0.86) + (ri === 0 ? 0 : 90);
        const fallMs = ri === 0 ? 760 : 1500;
        el.style.setProperty("--d", `${Math.round(start)}ms`);
        el.style.setProperty("--fdur", `${fallMs}ms`);
        el.style.setProperty("--fall", `${Math.round(fall)}px`);
      });
    });
  }, [lines, at, dur, trackRef]);

  let n = 0;
  return (
    <span ref={ref} aria-label={lines.join(" ")} className="block">
      {lines.map((line, li) => (
        <span key={li} className="block" data-row={li} aria-hidden="true">
          {line.split(" ").map((word, wi, words) => (
            <span key={wi}>
              <span className="inline-block whitespace-nowrap">
                {[...word].map((ch, ci) => {
                  n += 1;
                  return (
                    <span key={ci} className="hc" style={{ "--r": `${((n * 47) % 160) - 80}deg`, "--sway": `${((n * 31) % 9) - 4}px` }}>
                      <span className="hc-hair" />
                      <span className="hc-glyph">{ch}</span>
                    </span>
                  );
                })}
              </span>
              {wi < words.length - 1 ? " " : null}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}
