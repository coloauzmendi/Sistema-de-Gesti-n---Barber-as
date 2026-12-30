import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import { STATUS } from "../lib/booking.js";
import { api } from "../lib/dataService.js";
import { iconoMarca, iniciales } from "../lib/marca.js";
import { supabaseUrl } from "../lib/supabase.js";

/** Emblema del local: sus iniciales en un sello carbón con filete verde. Sin nombre (mientras carga o en el ingreso), una tijera, igual a public/icon.svg. */
export function BrandMark({ name, size = 32 }) {
  const letras = iniciales(name);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="32" cy="32" r="32" className="fill-accent" />
      <circle
        cx="32"
        cy="32"
        r="27.6"
        fill="none"
        className="stroke-glow"
        strokeWidth="1.4"
      />
      {letras ? (
        <text
          x="32"
          y="41.5"
          textAnchor="middle"
          fontSize="27"
          className="fill-onAccent font-display font-extrabold"
        >
          {letras}
        </text>
      ) : (
        <g
          transform="translate(17 17) scale(1.25)"
          fill="none"
          className="stroke-onAccent"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="6" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <path d="M8.12 8.12L12 12M20 4L8.12 15.88M14.8 14.8L20 20" />
        </g>
      )}
    </svg>
  );
}

/** Pone las iniciales del local en el ícono de la pestaña. */
export function useBrandIcon(name) {
  useEffect(() => {
    const link = document.querySelector('link[rel="icon"]');
    if (link && name) link.href = iconoMarca(name);
  }, [name]);
}

/** Logo completo: emblema + nombre. `tone="light"` para usar sobre fotos o fondos marinos. */
export function Wordmark({ name, size = 40, tone = "dark" }) {
  const [first, ...rest] = String(name || "").split(" ");
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <BrandMark name={name} size={size} />
      <span className="min-w-0 leading-none">
        <span
          className={`block truncate font-display text-[21px] font-extrabold [font-stretch:80%] ${tone === "light" ? "text-onAccent" : "text-ink"}`}
        >
          {first}
        </span>
        {rest.length > 0 && (
          <span
            className={`mt-0.5 block truncate text-[13px] font-semibold ${tone === "light" ? "text-glow" : "text-ink3"}`}
          >
            {rest.join(" ")}
          </span>
        )}
      </span>
    </span>
  );
}

const PRO_COLORS = {
  pine: "bg-pine",
  clay: "bg-clay",
  slate: "bg-slate",
  plum: "bg-plum",
  ochre: "bg-ochre",
};
export const PRO_COLOR_IDS = Object.keys(PRO_COLORS);

/**
 * Solo se aceptan fotos del propio sitio (/img/...) o subidas por el dueño a la carpeta
 * "fotos" de este mismo proyecto de Supabase. Nunca URLs externas.
 */
const STORAGE_PREFIX = supabaseUrl
  ? `${supabaseUrl}/storage/v1/object/public/fotos/`
  : null;
export const safePhoto = (src) => {
  if (typeof src !== "string") return null;
  if (/^\/img\/[A-Za-z0-9_-]+\.(webp|jpg|png)$/.test(src)) return src;
  if (
    STORAGE_PREFIX &&
    src.startsWith(STORAGE_PREFIX) &&
    /^(barberos|productos|local)\/[A-Za-z0-9_-]+\.webp$/.test(
      src.slice(STORAGE_PREFIX.length),
    )
  )
    return src;
  // Demo: la foto queda guardada en este navegador
  if (
    !supabaseUrl &&
    src.length < 400_000 &&
    /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(src)
  )
    return src;
  return null;
};

/** Elegir una foto: muestra la actual y un botón para subir otra desde el celular o la compu. */
export function PhotoPicker({ value, folder, onChange, label = "Foto" }) {
  const id = useId();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const src = safePhoto(value);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr("");
    setBusy(true);
    const r = await api.uploadPhoto(file, folder);
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    onChange(r.data);
  };
  return (
    <div>
      <p className="label">{label}</p>
      <div className="flex items-center gap-3">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-ctl border border-line bg-sunk text-[12px] text-ink3">
          {src ? (
            <img src={src} alt="" className="h-full w-full object-cover" />
          ) : (
            "Sin foto"
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? "Subiendo…" : src ? "Cambiar foto" : "Subir foto"}
          </button>
          {src && !busy && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onChange("")}
            >
              Quitar
            </button>
          )}
        </div>
        <input
          ref={input}
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          className="sr-only"
          onChange={pick}
          aria-label={label}
        />
      </div>
      {err && <p className="mt-1 text-[14px] text-signal">{err}</p>}
    </div>
  );
}

export function Avatar({ pro, size = 40 }) {
  const cls = PRO_COLORS[pro?.color] || "bg-pine";
  const foto = safePhoto(pro?.foto);
  if (foto) {
    return (
      <img
        src={foto}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="shrink-0 rounded-full object-cover object-top grayscale"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold text-card`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden="true"
    >
      {pro?.iniciales || "··"}
    </span>
  );
}

const TONES = {
  ok: "bg-freeSoft text-free",
  warn: "bg-warnSoft text-warn",
  live: "bg-accent text-onAccent",
  done: "bg-sunk text-ink2",
  off: "bg-sunk text-ink3 line-through",
  bad: "bg-signalSoft text-signal",
};

export function StatusPill({ estado }) {
  const meta = STATUS[estado] || STATUS.confirmado;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${TONES[meta.tone]}`}
    >
      {meta.label}
    </span>
  );
}

/**
 * Hoja inferior en celular, diálogo centrado en escritorio.
 * Bloquea el scroll de fondo, cierra con Escape y mantiene el foco adentro.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  full = false,
  onBack,
  top,
  variant,
}) {
  const ref = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const node = ref.current;
    const focusables = () =>
      [
        ...node.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((el) => !el.disabled);
    // Foco en el diálogo (sin anillo visible) salvo que un campo pida el foco.
    (node.querySelector("[data-autofocus]") || node).focus();
    const onKey = (e) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const list = focusables();
        if (!list.length) return;
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open, variant]);

  if (!open) return null;
  if (variant === "celebrate") {
    // Ventana especial (turno confirmado): oscura, centrada también en el celular, entra con un "pop".
    // Con key propia se arma de cero: no hereda el scroll del asistente que tenía abajo.
    return (
      <div
        key="celebrate"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      >
        <div
          className="backdrop-in absolute inset-0 bg-accent/70"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          ref={ref}
          role="dialog"
          tabIndex={-1}
          aria-modal="true"
          aria-labelledby={titleId}
          className="celebrate-in relative flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-[28px] bg-accent text-onAccent shadow-[0_40px_80px_-30px_rgb(0_0_0/0.6)] outline-none ring-1 ring-onAccent/10"
        >
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full text-onAccent/70 hover:bg-onAccent/10"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="overflow-y-auto overscroll-contain px-5 pb-6 pt-6 sm:px-7">
            {children}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div
      key="sheet"
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
    >
      <div
        className="backdrop-in absolute inset-0 bg-accent/55"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={ref}
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={titleId}
        className={`sheet-in relative flex w-full outline-none max-w-lg flex-col bg-card sm:rounded-[22px] ${
          full
            ? "h-[100dvh] sm:h-auto sm:max-h-[90dvh]"
            : "max-h-[92dvh] rounded-t-[22px]"
        }`}
      >
        <div className="flex items-center gap-2 border-b border-line px-4 pb-3 pt-4 sm:px-5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="btn btn-ghost btn-sm !min-h-10 !w-10 shrink-0 !p-0"
              aria-label="Volver"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-[22px]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm !min-h-10 !w-10 !p-0"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {top}
        <div className="sheet-body-in flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>
        {footer && (
          <div className="safe-bottom border-t border-line px-5 pt-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`rise fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-sm rounded-card px-4 py-3 text-[15px] font-medium sm:bottom-6 ${
        toast.tone === "error" ? "bg-signal text-card" : "bg-ink text-card"
      }`}
    >
      <span className="flex items-center justify-between gap-3">
        <span>{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            className="shrink-0 rounded-full px-3 py-1 font-semibold text-glow underline underline-offset-4 hover:bg-card/10"
            onClick={toast.action.run}
          >
            {toast.action.label}
          </button>
        )}
      </span>
    </div>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="rounded-ctl bg-signalSoft px-3 py-2.5 text-[15px] text-signal"
    >
      {children}
    </p>
  );
}

export function SectionHead({ id, title, children }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 id={id} className="text-[26px]">
        {title}
      </h2>
      {children}
    </div>
  );
}

/** Logo de WhatsApp (Simple Icons, CC0), para los botones que abren WhatsApp. */
export function WhatsAppIcon({ className = "h-4 w-4", ...rest }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}
