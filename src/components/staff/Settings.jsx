import { useState } from "react";
import {
  BellRing,
  CalendarClock,
  CalendarOff,
  ChevronRight,
  Copy,
  CreditCard,
  Link2,
  MessageSquareText,
  Plus,
  Store,
  Trash2,
} from "lucide-react";
import { api, mode } from "../../lib/dataService.js";
import { formatARS, RUBROS } from "../../lib/booking.js";
import {
  DAY_LONG,
  fmtDayLong,
  fmtDuration,
  isValidTime,
} from "../../lib/time.js";
import {
  cleanText,
  isValidName,
  LIMITS,
  normalizePhoneAR,
  formatPhone,
  uid,
} from "../../lib/validate.js";
import {
  Avatar,
  ErrorNote,
  PhotoPicker,
  PRO_COLOR_IDS,
  Sheet,
  safePhoto,
} from "../ui.jsx";
import { messages } from "../../lib/links.js";
import { useStaff } from "./context.js";

const int = (v, min, max) =>
  Math.min(max, Math.max(min, Math.round(Number(v) || 0)));

export default function SettingsSection() {
  const s = useStaff();
  const [svc, setSvc] = useState(null);
  const [sheet, setSheet] = useState(null); // "local" | "reservas" | "recordatorios" | "cierre" | "abonos" | "productos" | "resenas"
  const link = `${window.location.origin}/`;
  const closures = s.blocks
    .filter((k) => !k.barbero_id && k.fecha >= s.today)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const services = [...s.services].sort((a, b) => a.orden - b.orden);
  const close = () => setSheet(null);

  return (
    <section aria-labelledby="ed-h" className="space-y-8">
      <div>
        <h1 id="ed-h" className="text-[34px] leading-none sm:text-[40px]">
          Editar
        </h1>
        <p className="mt-2 text-[15px] text-ink2">
          Todo lo que ve el cliente en la web sale de acá.
        </p>
      </div>

      <div className="space-y-8 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-8">
          <Group
            title="Servicios y precios"
            action={
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  setSvc({
                    id: uid("srv"),
                    nombre: "",
                    categoria: s.services[0]?.categoria || "General",
                    descripcion: "",
                    duracion_min: 30,
                    precio: 10000,
                    orden: s.services.length + 1,
                    activo: true,
                  })
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nuevo
              </button>
            }
          >
            {services.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setSvc(x)}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-paper ${x.activo ? "" : "opacity-50"}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {x.nombre}
                  </span>
                  <span className="block text-[14px] text-ink3 lg:hidden">
                    {fmtDuration(x.duracion_min)}
                    {!x.activo && ", oculto en la web"}
                  </span>
                  <span className="hidden truncate text-[14px] text-ink3 lg:block">
                    {x.activo ? x.descripcion : "Oculto en la web"}
                  </span>
                </span>
                <span className="hidden w-28 truncate text-[14px] text-ink2 lg:block">
                  {x.categoria}
                </span>
                <span className="hidden w-20 text-[14px] text-ink2 lg:block">
                  {fmtDuration(x.duracion_min)}
                </span>
                <span className="num text-[19px] font-semibold lg:w-24 lg:text-right">
                  {formatARS(x.precio)}
                </span>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-ink3"
                  aria-hidden="true"
                />
              </button>
            ))}
          </Group>
        </div>

        <div className="space-y-8">
          <Group title="El negocio">
            <NavRow
              icon={Store}
              title="El local"
              detail={`${s.config.nombre_negocio}, ${s.config.direccion}`}
              onClick={() => setSheet("local")}
            />
            <NavRow
              icon={CalendarClock}
              title="Reglas para reservar"
              detail={`Turnos cada ${s.config.intervalo_minutos} min, hasta ${s.config.dias_max_reserva} días antes`}
              onClick={() => setSheet("reservas")}
            />
            <NavRow
              icon={BellRing}
              title="Recordatorios por WhatsApp"
              detail={
                s.config.recordatorio_auto
                  ? `Automáticos, ${fmtBefore(s.config.recordatorio_min)} antes del turno`
                  : "Apagados"
              }
              onClick={() => setSheet("recordatorios")}
            />
            <NavRow
              icon={CreditCard}
              title="Cobrar señas"
              detail={
                s.config.pagos_online
                  ? `Prendido, con Mercado Pago. ${s.services.filter((x) => Number(x.sena) > 0).length} servicios con seña`
                  : "Apagado"
              }
              onClick={() => setSheet("senas")}
            />
            <NavRow
              icon={MessageSquareText}
              title="Avisos para vos"
              detail={
                s.config.whatsapp_dueno
                  ? [
                      s.config.aviso_turno_nuevo && "turnos nuevos",
                      s.config.resumen_semanal && "resumen del lunes",
                      s.config.cumple_auto && "cumpleaños",
                    ]
                      .filter(Boolean)
                      .join(", ") || "Apagados"
                  : "Cargá tu WhatsApp para recibirlos"
              }
              onClick={() => setSheet("avisos")}
            />
            <NavRow
              icon={CalendarOff}
              title="Feriados y días cerrados"
              detail={
                closures.length
                  ? `Próximo: ${fmtDayLong(closures[0].fecha)}`
                  : "Ninguno cargado"
              }
              onClick={() => setSheet("cierre")}
            />
          </Group>

          <div className="card flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brandSoft text-brand">
              <Link2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Link para reservar</p>
              <p className="truncate text-[15px] text-ink3">{link}</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                navigator.clipboard
                  ?.writeText(link)
                  .then(() =>
                    s.notify(
                      "Link copiado. Pegalo en tu Instagram y WhatsApp.",
                    ),
                  )
              }
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copiar
            </button>
          </div>

          {mode === "demo" && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                api.resetDemo();
                s.notify("Datos de demo restaurados.");
              }}
            >
              Restaurar datos de demo
            </button>
          )}
        </div>
      </div>

      <ServiceSheet value={svc} onClose={() => setSvc(null)} />
      <ShopSheet open={sheet === "local"} onClose={close} />
      <RulesSheet open={sheet === "reservas"} onClose={close} />
      <RemindersSheet open={sheet === "recordatorios"} onClose={close} />
      <DepositsSheet open={sheet === "senas"} onClose={close} />
      <AlertsSheet open={sheet === "avisos"} onClose={close} />
      <ClosingSheet
        open={sheet === "cierre"}
        closures={closures}
        onClose={close}
      />
    </section>
  );
}

const fmtBefore = (min) =>
  Number(min) >= 60
    ? Number(min) === 60
      ? "1 hora"
      : `${Number(min) / 60} horas`
    : `${min} min`;

export function workDays(horarios = {}) {
  const on = [1, 2, 3, 4, 5, 6, 0].filter((d) => horarios?.[d]?.activo);
  if (!on.length) return "Sin días cargados";
  return on.map((d) => DAY_LONG[d].slice(0, 3)).join(", ");
}

function NavRow({ icon: Icon, title, detail, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-paper"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sunk text-ink2">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block truncate text-[14px] text-ink3">{detail}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-ink3" aria-hidden="true" />
    </button>
  );
}

function Group({ title, action, children }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[22px]">{title}</h2>
        {action}
      </div>
      <div className="card divide-y divide-line overflow-hidden">
        {children}
      </div>
    </div>
  );
}

function useDraft(value) {
  const [draft, setDraft] = useState(null);
  const [src, setSrc] = useState(null);
  if (value !== src) {
    setSrc(value);
    setDraft(value ? structuredClone(value) : null);
  }
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  return [draft, set, setDraft];
}

function ServiceSheet({ value, onClose }) {
  const s = useStaff();
  const [d, set] = useDraft(value);
  const [err, setErr] = useState("");
  // Al cerrar, value pasa a null antes que el borrador: sin esto la pantalla quedaba en blanco
  if (!d || !value) return null;
  const cats = [...new Set(s.services.map((x) => x.categoria))];
  const save = async () => {
    const nombre = cleanText(d.nombre, LIMITS.short);
    if (nombre.length < 2) return setErr("Poné un nombre.");
    const r = await s.act.saveService({
      ...d,
      nombre,
      categoria: cleanText(d.categoria, 40) || "General",
      descripcion: cleanText(d.descripcion, LIMITS.long),
      duracion_min: int(d.duracion_min, 5, 480),
      precio: int(d.precio, 0, 10000000),
      sena: Math.min(int(d.sena || 0, 0, 10000000), int(d.precio, 0, 10000000)),
    });
    if (r.ok) onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={value.nombre || "Nuevo servicio"}
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-4">
        <Field label="Nombre" id="sv-n">
          <input
            id="sv-n"
            className="field"
            maxLength={LIMITS.short}
            value={d.nombre}
            onChange={(e) => set("nombre", e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio" id="sv-p">
            <input
              id="sv-p"
              className="field num !text-[20px]"
              inputMode="numeric"
              value={d.precio}
              onChange={(e) => set("precio", e.target.value.replace(/\D/g, ""))}
            />
          </Field>
          <Field label="Duración (min)" id="sv-d">
            <select
              id="sv-d"
              className="field"
              value={d.duracion_min}
              onChange={(e) => set("duracion_min", Number(e.target.value))}
            >
              {[15, 20, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240].map(
                (m) => (
                  <option key={m} value={m}>
                    {fmtDuration(m)}
                  </option>
                ),
              )}
            </select>
          </Field>
        </div>
        <Field label="Categoría" id="sv-c">
          <input
            id="sv-c"
            className="field"
            list="sv-cats"
            maxLength={40}
            value={d.categoria}
            onChange={(e) => set("categoria", e.target.value)}
          />
          <datalist id="sv-cats">
            {cats.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Descripción (opcional)" id="sv-ds">
          <input
            id="sv-ds"
            className="field"
            maxLength={LIMITS.long}
            value={d.descripcion}
            onChange={(e) => set("descripcion", e.target.value)}
          />
        </Field>
        <Field label="Seña online (opcional)" id="sv-sn">
          <input
            id="sv-sn"
            className="field num"
            inputMode="numeric"
            placeholder="0 = sin seña"
            value={d.sena || ""}
            onChange={(e) => set("sena", e.target.value.replace(/\D/g, ""))}
          />
          <p className="mt-1 text-[14px] text-ink3">
            {s.config.pagos_online
              ? "El cliente la paga con Mercado Pago al reservar. Sirve para servicios largos, como color."
              : "Se cobra solo si prendés las señas en Editar, Cobrar señas."}
          </p>
        </Field>
        <Toggle
          label="Visible en la web"
          checked={d.activo}
          onChange={(v) => set("activo", v)}
        />
        <ErrorNote>{err}</ErrorNote>
      </div>
    </Sheet>
  );
}

export function ProSheet({ value, onClose }) {
  const s = useStaff();
  const [d, set] = useDraft(value);
  const [err, setErr] = useState("");
  // Al cerrar, value pasa a null antes que el borrador: sin esto la pantalla quedaba en blanco
  if (!d || !value) return null;
  const setDay = (dow, patch) =>
    set("horarios", {
      ...d.horarios,
      [dow]: { ...(d.horarios?.[dow] || {}), ...patch },
    });
  const save = async () => {
    const nombre = cleanText(d.nombre, LIMITS.name);
    if (!isValidName(nombre)) return setErr("Poné el nombre.");
    for (const day of Object.values(d.horarios || {})) {
      for (const w of [day?.manana, day?.tarde]) {
        if (w && (!isValidTime(w[0]) || !isValidTime(w[1]) || w[0] >= w[1]))
          return setErr(
            "Revisá los horarios: el fin tiene que ser después del inicio.",
          );
      }
    }
    const ini = nombre
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("");
    const r = await s.act.saveBarber({
      ...d,
      nombre,
      iniciales: ini,
      especialidad: "",
      foto: safePhoto(d.foto) || "",
      telefono: normalizePhoneAR(d.telefono) || "",
      comision_pct: int(d.comision_pct, 0, 100),
    });
    if (r.ok) onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={value.nombre || `Nuevo ${s.words.pro}`}
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-4">
        <Field label="Nombre y apellido" id="pr-n">
          <input
            id="pr-n"
            className="field"
            maxLength={LIMITS.name}
            value={d.nombre}
            onChange={(e) => set("nombre", e.target.value)}
          />
        </Field>
        <PhotoPicker
          label="Foto para la web"
          folder="barberos"
          value={d.foto}
          onChange={(v) => set("foto", v)}
        />
        <div>
          <div>
            <p className="label">Color (para distinguirlo en la agenda)</p>
            <div className="flex gap-2">
              {PRO_COLOR_IDS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  aria-pressed={d.color === c}
                  onClick={() => set("color", c)}
                  className={`h-9 w-9 rounded-full bg-${c} ring-offset-2 ring-offset-card ${d.color === c ? "ring-2 ring-ink" : ""}`}
                />
              ))}
            </div>
          </div>
        </div>
        <div>
          <p className="label">Horarios (mañana y tarde)</p>
          <ul className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
              const day = d.horarios?.[dow] || { activo: false };
              return (
                <li key={dow} className="rounded-ctl border border-line p-2.5">
                  <label className="flex min-h-9 items-center gap-3 font-semibold">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-[rgb(var(--ink))]"
                      checked={Boolean(day.activo)}
                      onChange={(e) =>
                        setDay(dow, {
                          activo: e.target.checked,
                          manana: day.manana ?? ["09:00", "13:00"],
                          tarde: day.tarde ?? ["16:00", "20:00"],
                        })
                      }
                    />
                    {DAY_LONG[dow]}
                  </label>
                  {day.activo && (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {["manana", "tarde"].map((shift) => (
                        <Shift
                          key={shift}
                          label={shift === "manana" ? "Mañana" : "Tarde"}
                          value={day[shift]}
                          onChange={(v) => setDay(dow, { [shift]: v })}
                        />
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <Toggle
          label="Atiende (si lo apagás, no aparece en la web)"
          checked={d.activo}
          onChange={(v) => set("activo", v)}
        />
        {mode === "supabase" && (
          <p className="text-[14px] text-ink3">
            Para que entre a la app, creale un usuario en Supabase Auth y
            asignalo en la tabla perfiles.
          </p>
        )}
        <ErrorNote>{err}</ErrorNote>
      </div>
    </Sheet>
  );
}

function Shift({ label, value, onChange }) {
  const on = Array.isArray(value);
  return (
    <div>
      <label className="flex items-center gap-2 text-[14px] text-ink2">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[rgb(var(--ink))]"
          checked={on}
          onChange={(e) =>
            onChange(
              e.target.checked
                ? label === "Mañana"
                  ? ["09:00", "13:00"]
                  : ["16:00", "20:00"]
                : null,
            )
          }
        />
        {label}
      </label>
      {on && (
        <div className="mt-1 flex items-center gap-1">
          <input
            type="time"
            aria-label={`${label} desde`}
            className="field num !min-h-10 !px-2 !py-1 !text-[16px]"
            value={value[0]}
            onChange={(e) => onChange([e.target.value, value[1]])}
          />
          <input
            type="time"
            aria-label={`${label} hasta`}
            className="field num !min-h-10 !px-2 !py-1 !text-[16px]"
            value={value[1]}
            onChange={(e) => onChange([value[0], e.target.value])}
          />
        </div>
      )}
    </div>
  );
}

function useConfigSave(onClose) {
  const s = useStaff();
  return async (patch) => {
    const r = await s.act.saveConfig({ ...s.config, ...patch });
    if (r.ok) onClose();
  };
}

function ShopSheet({ open, onClose }) {
  const s = useStaff();
  const [d, set] = useDraft(open ? s.config : null);
  const [err, setErr] = useState("");
  const saveCfg = useConfigSave(onClose);
  if (!d) return null;
  // Una base sin el schema.sql nuevo todavía no tiene esta columna
  const conFoto = "foto_local" in s.config;
  const save = () => {
    const nombre = cleanText(d.nombre_negocio, LIMITS.short);
    if (nombre.length < 2) return setErr("Poné el nombre del local.");
    const wa = normalizePhoneAR(d.telefono_whatsapp);
    if (!wa) return setErr("El WhatsApp del local no es válido.");
    return saveCfg({
      rubro: d.rubro,
      nombre_negocio: nombre,
      bajada: cleanText(d.bajada, LIMITS.short),
      direccion: cleanText(d.direccion, LIMITS.short),
      ciudad: cleanText(d.ciudad, LIMITS.short),
      horario_texto: cleanText(d.horario_texto, LIMITS.short),
      instagram: cleanText(d.instagram, 40).replace(/[^\w.@]/g, ""),
      alias_pago: cleanText(d.alias_pago, 40).replace(/[^A-Za-z0-9.-]/g, ""),
      texto_local: String(d.texto_local || "")
        .split(/\n\s*\n/)
        .map((p) => cleanText(p, 600))
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 600),
      telefono_whatsapp: wa,
      ...(conFoto && { foto_local: safePhoto(d.foto_local) || "" }),
    });
  };
  const txt = (k, label, max = LIMITS.short) => (
    <Field label={label} id={`cf-${k}`}>
      <input
        id={`cf-${k}`}
        className="field"
        maxLength={max}
        value={d[k] ?? ""}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  return (
    <Sheet
      open
      onClose={onClose}
      title="El local"
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-4">
        {txt("nombre_negocio", "Nombre")}
        {txt("bajada", "Frase de la portada")}
        <div className="grid grid-cols-2 gap-3">
          {txt("direccion", "Dirección")}
          {txt("ciudad", "Ciudad")}
        </div>
        {txt("horario_texto", "Horario (como se lee en la web)")}
        <Field label="WhatsApp del local" id="cf-wa">
          <input
            id="cf-wa"
            className="field num !text-[20px]"
            type="tel"
            maxLength={LIMITS.phone}
            value={d.telefono_whatsapp}
            onChange={(e) => set("telefono_whatsapp", e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {txt("instagram", "Instagram", 40)}
          {txt("alias_pago", "Alias para transferir", 40)}
        </div>
        <Field
          label="Texto de “Te esperamos” (una línea en blanco separa párrafos)"
          id="cf-texto"
        >
          <textarea
            id="cf-texto"
            rows={6}
            className="field resize-y"
            maxLength={600}
            value={d.texto_local ?? ""}
            onChange={(e) => set("texto_local", e.target.value)}
          />
        </Field>
        {conFoto && (
          <PhotoPicker
            label="Foto del local (parada, se ve al lado de “Te esperamos”)"
            folder="local"
            value={d.foto_local}
            onChange={(v) => set("foto_local", v)}
          />
        )}
        <Field label="Rubro" id="cf-rubro">
          <select
            id="cf-rubro"
            className="field"
            value={d.rubro || "barberia"}
            onChange={(e) => set("rubro", e.target.value)}
          >
            {Object.entries(RUBROS).map(([id, w]) => (
              <option key={id} value={id}>
                {w.local[0].toUpperCase() + w.local.slice(1)} ({w.pros})
              </option>
            ))}
          </select>
        </Field>
        <ErrorNote>{err}</ErrorNote>
      </div>
    </Sheet>
  );
}

function RulesSheet({ open, onClose }) {
  const s = useStaff();
  const [d, set] = useDraft(open ? s.config : null);
  const saveCfg = useConfigSave(onClose);
  if (!d) return null;
  const save = () =>
    saveCfg({
      intervalo_minutos: [15, 20, 30, 45, 60].includes(
        Number(d.intervalo_minutos),
      )
        ? Number(d.intervalo_minutos)
        : 30,
      antelacion_min_horas: int(d.antelacion_min_horas, 0, 168),
      cancelacion_min_horas: int(d.cancelacion_min_horas, 0, 168),
      dias_max_reserva: int(d.dias_max_reserva, 1, 180),
      fidelidad_cada: int(d.fidelidad_cada, 0, 50),
    });
  const num = (k, label, hint) => (
    <Field label={label} id={`rg-${k}`}>
      <input
        id={`rg-${k}`}
        className="field num !text-[20px]"
        inputMode="numeric"
        value={d[k] ?? ""}
        onChange={(e) => set(k, e.target.value.replace(/\D/g, "").slice(0, 3))}
      />
      {hint && <p className="mt-1 text-[13px] text-ink3">{hint}</p>}
    </Field>
  );
  return (
    <Sheet
      open
      onClose={onClose}
      title="Reglas para reservar"
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-4">
        <Field label="Un turno cada" id="rg-int">
          <select
            id="rg-int"
            className="field"
            value={d.intervalo_minutos}
            onChange={(e) => set("intervalo_minutos", Number(e.target.value))}
          >
            {[15, 20, 30, 45, 60].map((m) => (
              <option key={m} value={m}>
                {m} minutos
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {num("dias_max_reserva", "Se puede reservar hasta", "días antes")}
          {num(
            "antelacion_min_horas",
            "Reservar con al menos",
            "horas de aviso",
          )}
          {num(
            "cancelacion_min_horas",
            "Cancelar hasta",
            "horas antes del turno",
          )}
          {num(
            "fidelidad_cada",
            "Beneficio cada",
            "visitas (0 = sin beneficio)",
          )}
        </div>
      </div>
    </Sheet>
  );
}

function RemindersSheet({ open, onClose }) {
  const s = useStaff();
  const [d, set] = useDraft(open ? s.config : null);
  const saveCfg = useConfigSave(onClose);
  if (!d) return null;
  const sample = {
    cliente_nombre: "Tobías",
    fecha: s.today,
    hora_inicio: "17:30",
    servicio_nombre: s.services[0]?.nombre || "Corte",
  };
  const save = () =>
    saveCfg({
      recordatorio_auto: Boolean(d.recordatorio_auto),
      recordatorio_min: [30, 60, 120, 180].includes(Number(d.recordatorio_min))
        ? Number(d.recordatorio_min)
        : 60,
    });
  return (
    <Sheet
      open
      onClose={onClose}
      title="Recordatorios por WhatsApp"
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-5">
        <p className="text-ink2">
          Cada cliente que reservó con su WhatsApp recibe un mensaje antes del
          turno, sin que nadie tenga que mandarlo. Menos olvidos, menos sillas
          vacías.
        </p>
        <Toggle
          label="Mandar recordatorios automáticos"
          checked={d.recordatorio_auto}
          onChange={(v) => set("recordatorio_auto", v)}
        />
        {d.recordatorio_auto && (
          <>
            <div>
              <p className="label">Cuánto antes</p>
              <div className="grid grid-cols-4 gap-2">
                {[30, 60, 120, 180].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="chip justify-center"
                    aria-pressed={Number(d.recordatorio_min) === m}
                    onClick={() => set("recordatorio_min", m)}
                  >
                    {fmtBefore(m)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="label">Así le llega</p>
              <p className="rounded-card rounded-tl-[4px] bg-brandSoft px-4 py-3 text-[15px] leading-relaxed text-ink">
                {messages.autoReminder(
                  sample,
                  s.config,
                  Number(d.recordatorio_min) || 60,
                )}
              </p>
            </div>
          </>
        )}
        <p className="text-[14px] text-ink3">
          {mode === "demo"
            ? "En la demo el envío es simulado: el turno se marca como avisado, pero no sale ningún mensaje."
            : "Los mensajes salen desde el número de WhatsApp Business del local, configurado en el servidor (ver docs/RECORDATORIOS.md)."}
        </p>
      </div>
    </Sheet>
  );
}

function ClosingSheet({ open, closures, onClose }) {
  const s = useStaff();
  const [fecha, setFecha] = useState("");
  const [motivo, setMotivo] = useState("Feriado");
  if (!open) return null;
  const add = async () => {
    if (!fecha || fecha < s.today) return;
    const r = await s.act.createBlock({
      barbero_id: null,
      fecha,
      hora_inicio: null,
      hora_fin: null,
      motivo: cleanText(motivo) || "Cerrado",
    });
    if (r.ok) setFecha("");
  };
  return (
    <Sheet open onClose={onClose} title="Feriados y días cerrados">
      <div className="space-y-5">
        {closures.length > 0 && (
          <ul className="card divide-y divide-line">
            {closures.map((k) => (
              <li key={k.id} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {fmtDayLong(k.fecha)}
                  </span>
                  <span className="block text-[14px] text-ink3">
                    {k.motivo}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !w-10 !p-0"
                  aria-label={`Abrir de nuevo el ${fmtDayLong(k.fecha)}`}
                  onClick={() => s.act.deleteBlock(k.id)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Día" id="cl-d">
            <input
              id="cl-d"
              type="date"
              min={s.today}
              className="field"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </Field>
          <Field label="Motivo" id="cl-m">
            <input
              id="cl-m"
              className="field"
              maxLength={LIMITS.short}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </Field>
        </div>
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={add}
          disabled={!fecha}
        >
          Cerrar ese día
        </button>
        <p className="text-[14px] text-ink3">
          Ese día nadie puede reservar en la web. Los turnos ya sacados no se
          borran: revisalos en Turnos.
        </p>
      </div>
    </Sheet>
  );
}

function Field({ label, id, children }) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        className="h-5 w-5 accent-[rgb(var(--ink))]"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

/** Señas online con Mercado Pago: se prende acá y se elige el monto en cada servicio. */
function DepositsSheet({ open, onClose }) {
  const s = useStaff();
  const [d, set] = useDraft(open ? s.config : null);
  const saveCfg = useConfigSave(onClose);
  if (!d) return null;
  const withSena = s.services.filter((x) => Number(x.sena) > 0);
  return (
    <Sheet
      open
      onClose={onClose}
      title="Cobrar señas"
      footer={
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={() =>
            saveCfg({
              pagos_online: Boolean(d.pagos_online),
              sena_minutos: [10, 15, 20, 30].includes(Number(d.sena_minutos))
                ? Number(d.sena_minutos)
                : 15,
            })
          }
        >
          Guardar
        </button>
      }
    >
      <div className="space-y-5">
        <p className="text-ink2">
          En los servicios que elijas, el cliente paga una seña con Mercado Pago
          para confirmar el turno. Si no viene, la seña queda para vos. Si
          cancela a tiempo, se le devuelve sola.
        </p>
        <Toggle
          label="Pedir seña en los servicios que la tengan"
          checked={d.pagos_online}
          onChange={(v) => set("pagos_online", v)}
        />
        <div>
          <p className="label">Tiempo para pagarla</p>
          <div className="grid grid-cols-4 gap-2">
            {[10, 15, 20, 30].map((m) => (
              <button
                key={m}
                type="button"
                className="chip justify-center"
                aria-pressed={Number(d.sena_minutos || 15) === m}
                onClick={() => set("sena_minutos", m)}
              >
                {m} min
              </button>
            ))}
          </div>
          <p className="mt-1 text-[14px] text-ink3">
            Si no la paga en ese tiempo, el horario se libera solo.
          </p>
        </div>
        <div>
          <p className="label">Servicios con seña</p>
          {withSena.length ? (
            <ul className="divide-y divide-line rounded-card border border-line">
              {withSena.map((x) => (
                <li
                  key={x.id}
                  className="flex justify-between gap-3 px-4 py-2.5"
                >
                  <span>{x.nombre}</span>
                  <span className="num font-semibold">{formatARS(x.sena)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-ink3">
              Ninguno todavía. Abrí un servicio y poné el monto en &quot;Seña
              online&quot;.
            </p>
          )}
        </div>
        <p className="text-[14px] text-ink3">
          {mode === "demo"
            ? "En la demo el pago es simulado: no sale plata de ningún lado."
            : "Necesita la cuenta de Mercado Pago del local conectada en el servidor (ver docs/PAGOS.md)."}
        </p>
      </div>
    </Sheet>
  );
}

/** Avisos al dueño por WhatsApp: turno nuevo, resumen del lunes y saludo de cumpleaños. */
function AlertsSheet({ open, onClose }) {
  const s = useStaff();
  const [d, set] = useDraft(open ? s.config : null);
  const [err, setErr] = useState("");
  const saveCfg = useConfigSave(onClose);
  if (!d) return null;
  const save = () => {
    const raw = String(
      d.whatsapp_dueno_txt ?? formatPhone(d.whatsapp_dueno || ""),
    ).trim();
    const wa = raw ? normalizePhoneAR(raw) : "";
    if (raw && !wa)
      return setErr("Revisá tu WhatsApp: con código de área, sin 0 ni 15.");
    saveCfg({
      whatsapp_dueno: wa || "",
      aviso_turno_nuevo: Boolean(d.aviso_turno_nuevo),
      resumen_semanal: Boolean(d.resumen_semanal),
      cumple_auto: Boolean(d.cumple_auto),
    });
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Avisos para vos"
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-5">
        <p className="text-ink2">
          Te llegan a tu WhatsApp, sin abrir la agenda.
        </p>
        <Field label="Tu WhatsApp personal" id="al-wa">
          <input
            id="al-wa"
            className="field num"
            inputMode="tel"
            placeholder="341 555 1234"
            value={d.whatsapp_dueno_txt ?? formatPhone(d.whatsapp_dueno || "")}
            onChange={(e) => set("whatsapp_dueno_txt", e.target.value)}
          />
          <p className="mt-1 text-[14px] text-ink3">
            Tiene que ser otro número que el del local.
          </p>
        </Field>
        <Toggle
          label="Avisarme cada turno nuevo que sacan por la web"
          checked={d.aviso_turno_nuevo}
          onChange={(v) => set("aviso_turno_nuevo", v)}
        />
        <Toggle
          label="Mandarme el resumen de la semana los lunes"
          checked={d.resumen_semanal}
          onChange={(v) => set("resumen_semanal", v)}
        />
        <Toggle
          label="Saludar solo a los clientes en su cumpleaños"
          checked={d.cumple_auto}
          onChange={(v) => set("cumple_auto", v)}
        />
        <ErrorNote>{err}</ErrorNote>
        <p className="text-[14px] text-ink3">
          {mode === "demo"
            ? "En la demo no sale ningún mensaje."
            : "Salen desde el WhatsApp Business del local, configurado en el servidor (ver docs/RECORDATORIOS.md)."}
        </p>
      </div>
    </Sheet>
  );
}
