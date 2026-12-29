// Abonos mensuales, productos y reseñas en Google. Cada uno es una sección del menú (inline)
// o una ventana; los formularios de alta y edición siempre abren en ventana.
import { useEffect, useState } from "react";
import { Plus, Printer, Trash2 } from "lucide-react";
import { mode } from "../../lib/dataService.js";
import { formatARS, PAY_METHODS } from "../../lib/booking.js";
import { messages, safeReviewLink } from "../../lib/links.js";
import { MONTH_SHORT } from "../../lib/time.js";
import {
  cleanText,
  formatPhone,
  isValidName,
  LIMITS,
  normalizePhoneAR,
} from "../../lib/validate.js";
import { ErrorNote, Sheet, safePhoto } from "../ui.jsx";
import { useStaff } from "./context.js";

const int = (v, min, max) =>
  Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
const monthName = (mes) => MONTH_SHORT[Number(mes.slice(5, 7)) - 1];

/** Estado del abono de un cliente este mes (para cobrar un turno con el abono). */
export function abonoStatus(s, telefono) {
  if (!telefono) return null;
  const a = (s.abonados || []).find((x) => x.activo && x.telefono === telefono);
  const plan = a && (s.planes || []).find((p) => p.id === a.plan_id);
  if (!a || !plan) return null;
  const mes = s.today.slice(0, 7);
  const pagado = (s.pagos_abono || []).some(
    (p) => p.abonado_id === a.id && p.mes === mes,
  );
  const usados = s.bookings.filter(
    (b) =>
      b.cliente_telefono === telefono &&
      b.pago_metodo === "abono" &&
      b.fecha.startsWith(mes),
  ).length;
  return {
    abonado: a,
    plan,
    pagado,
    usados,
    quedan: Math.max(0, plan.cortes_mes - usados),
  };
}

function Field({ label, id, hint, children }) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-[13px] text-ink3">{hint}</p>}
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

const money = (v, set) => ({
  className: "field num !text-[20px]",
  inputMode: "numeric",
  value: v ?? "",
  onChange: (e) => set(e.target.value.replace(/\D/g, "").slice(0, 9)),
});

/** Página del menú o ventana, con el mismo contenido. */
function Frame({ inline, title, onClose, footer, children }) {
  if (!inline)
    return (
      <Sheet open onClose={onClose} title={title} footer={footer}>
        {children}
      </Sheet>
    );
  return (
    <section className="space-y-5 lg:max-w-3xl">
      <h1 className="text-[34px] leading-none">{title}</h1>
      <div className="card p-5">{children}</div>
      {footer && <div className="lg:max-w-xs">{footer}</div>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Abonos mensuales                                                    */
/* ------------------------------------------------------------------ */
export function AbonosSheet({ open, onClose, inline }) {
  const s = useStaff();
  const [view, setView] = useState({ kind: "list" });
  useEffect(() => {
    if (open) setView({ kind: "list" });
  }, [open]);
  if (!open && !inline) return null;
  const back = () => setView({ kind: "list" });
  const form =
    view.kind === "plan" ? (
      <PlanForm
        value={view.value}
        onBack={inline ? undefined : back}
        onClose={inline ? back : onClose}
        done={back}
      />
    ) : view.kind === "abonado" ? (
      <AbonadoForm
        value={view.value}
        onBack={inline ? undefined : back}
        onClose={inline ? back : onClose}
        done={back}
      />
    ) : null;
  if (form && !inline) return form;

  const mes = s.today.slice(0, 7);
  const planes = s.planes || [];
  const abonados = (s.abonados || []).filter((a) => a.activo);
  return (
    <>
      <Frame inline={inline} onClose={onClose} title="Abonos mensuales">
        <div className="space-y-6">
          <p className="text-ink2">
            El cliente paga un monto fijo por mes y tiene sus cortes incluidos.
            Los abonos activos aparecen en la web.
          </p>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-[19px]">Planes</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  setView({
                    kind: "plan",
                    value: {
                      nombre: "",
                      descripcion: "",
                      precio: "",
                      cortes_mes: 2,
                      activo: true,
                    },
                  })
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nuevo plan
              </button>
            </div>
            {planes.length ? (
              <ul className="card divide-y divide-line overflow-hidden">
                {planes.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setView({ kind: "plan", value: p })}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-paper ${p.activo ? "" : "opacity-50"}`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{p.nombre}</span>
                        <span className="block text-[14px] text-ink3">
                          {p.cortes_mes}{" "}
                          {p.cortes_mes === 1 ? "corte" : "cortes"} por mes
                          {p.activo ? "" : ", oculto"}
                        </span>
                      </span>
                      <span className="num text-[19px] font-semibold">
                        {formatARS(p.precio)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15px] text-ink3">Todavía no hay planes.</p>
            )}
          </div>

          {planes.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-[19px]">Abonados</h3>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    setView({
                      kind: "abonado",
                      value: {
                        nombre: "",
                        telefono: "",
                        plan_id:
                          planes.find((p) => p.activo)?.id || planes[0].id,
                        desde: s.today,
                        activo: true,
                      },
                    })
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Sumar
                </button>
              </div>
              {abonados.length ? (
                <ul className="card divide-y divide-line overflow-hidden">
                  {abonados.map((a) => {
                    const st = abonoStatus(s, a.telefono);
                    return (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => setView({ kind: "abonado", value: a })}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-paper"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">
                              {a.nombre}
                            </span>
                            <span className="block text-[14px] text-ink3">
                              {st?.plan.nombre || "Sin plan"}
                              {st
                                ? `, usó ${st.usados} de ${st.plan.cortes_mes}`
                                : ""}
                            </span>
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[13px] font-semibold ${st?.pagado ? "bg-brandSoft text-brand" : "bg-warnSoft text-warn"}`}
                          >
                            {st?.pagado
                              ? `Pagó ${monthName(mes)}`
                              : `Debe ${monthName(mes)}`}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[15px] text-ink3">Nadie abonado todavía.</p>
              )}
            </div>
          )}
        </div>
      </Frame>
      {inline && form}
    </>
  );
}

function PlanForm({ value, onBack, onClose, done }) {
  const s = useStaff();
  const [d, setD] = useState(value);
  const [err, setErr] = useState("");
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const nombre = cleanText(d.nombre, 60);
    if (nombre.length < 2) return setErr("Poné el nombre del plan.");
    if (!(Number(d.precio) > 0)) return setErr("Poné el precio por mes.");
    const r = await s.act.saveRow("planes", {
      ...d,
      nombre,
      descripcion: cleanText(d.descripcion, 160),
      precio: int(d.precio, 1, 10000000),
      cortes_mes: int(d.cortes_mes, 1, 31),
      activo: Boolean(d.activo),
    });
    if (r.ok) done();
  };
  const remove = async () => {
    if ((s.abonados || []).some((a) => a.plan_id === d.id && a.activo))
      return setErr("Hay abonados en este plan. Ocultalo en vez de borrarlo.");
    const r = await s.act.deleteRow("planes", d.id, "Plan borrado.");
    if (r.ok) done();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      onBack={onBack}
      title={value.nombre || "Nuevo plan"}
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-4">
        <Field label="Nombre" id="pl-n">
          <input
            id="pl-n"
            className="field"
            maxLength={60}
            placeholder="Abono corte"
            value={d.nombre}
            onChange={(e) => set("nombre", e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio por mes" id="pl-p">
            <input id="pl-p" {...money(d.precio, (v) => set("precio", v))} />
          </Field>
          <Field label="Cortes por mes" id="pl-c">
            <input
              id="pl-c"
              className="field num !text-[20px]"
              inputMode="numeric"
              value={d.cortes_mes}
              onChange={(e) =>
                set("cortes_mes", e.target.value.replace(/\D/g, "").slice(0, 2))
              }
            />
          </Field>
        </div>
        <Field label="Qué incluye (se ve en la web)" id="pl-d">
          <input
            id="pl-d"
            className="field"
            maxLength={160}
            value={d.descripcion}
            onChange={(e) => set("descripcion", e.target.value)}
          />
        </Field>
        <Toggle
          label="Mostrar en la web"
          checked={d.activo}
          onChange={(v) => set("activo", v)}
        />
        <ErrorNote>{err}</ErrorNote>
        {d.id && (
          <button
            type="button"
            className="btn btn-ghost btn-sm text-signal"
            onClick={remove}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Borrar plan
          </button>
        )}
      </div>
    </Sheet>
  );
}

function AbonadoForm({ value, onBack, onClose, done }) {
  const s = useStaff();
  const [d, setD] = useState({
    ...value,
    telefono: value.telefono ? formatPhone(value.telefono) : "",
  });
  const [metodo, setMetodo] = useState("efectivo");
  const [err, setErr] = useState("");
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const planes = s.planes || [];
  const st = value.id ? abonoStatus(s, value.telefono) : null;
  const mes = s.today.slice(0, 7);
  const save = async () => {
    const nombre = cleanText(d.nombre, LIMITS.name);
    const telefono = normalizePhoneAR(d.telefono);
    if (!isValidName(nombre)) return setErr("Poné el nombre.");
    if (!telefono)
      return setErr(
        "Poné el WhatsApp: con él se reconoce al cliente cuando viene.",
      );
    if (
      (s.abonados || []).some(
        (a) => a.activo && a.telefono === telefono && a.id !== d.id,
      )
    )
      return setErr("Ese cliente ya tiene un abono.");
    const r = await s.act.saveRow("abonados", {
      ...d,
      nombre,
      telefono,
      activo: true,
    });
    if (r.ok) done();
  };
  const charge = async () => {
    const plan = planes.find((p) => p.id === value.plan_id);
    if (!plan) return;
    await s.act.saveRow(
      "pagos_abono",
      { abonado_id: value.id, mes, monto: plan.precio, metodo, fecha: s.today },
      `Cobrado el mes de ${monthName(mes)}.`,
    );
  };
  const remove = async () => {
    const r = await s.act.saveRow(
      "abonados",
      { ...value, activo: false },
      "Abono dado de baja.",
    );
    if (r.ok) done();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      onBack={onBack}
      title={value.nombre || "Sumar abonado"}
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-4">
        {st && (
          <div className="rounded-card bg-sunk p-4">
            <p className="text-[15px] text-ink2">
              {st.plan.nombre}, {formatARS(st.plan.precio)} por mes. Usó{" "}
              {st.usados} de {st.plan.cortes_mes} cortes en {monthName(mes)}.
            </p>
            {st.pagado ? (
              <p className="mt-2 font-semibold text-brand">
                Ya pagó {monthName(mes)}.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {PAY_METHODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="chip justify-center"
                      aria-pressed={metodo === m.id}
                      onClick={() => setMetodo(m.id)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn-primary w-full"
                  onClick={charge}
                >
                  Cobrar {monthName(mes)}: {formatARS(st.plan.precio)}
                </button>
              </div>
            )}
          </div>
        )}
        <Field label="Nombre" id="ab-n">
          <input
            id="ab-n"
            className="field"
            maxLength={LIMITS.name}
            value={d.nombre}
            onChange={(e) => set("nombre", e.target.value)}
          />
        </Field>
        <Field label="WhatsApp" id="ab-t">
          <input
            id="ab-t"
            className="field num !text-[20px]"
            type="tel"
            maxLength={LIMITS.phone}
            value={d.telefono}
            onChange={(e) => set("telefono", e.target.value)}
          />
        </Field>
        <Field label="Plan" id="ab-p">
          <select
            id="ab-p"
            className="field"
            value={d.plan_id}
            onChange={(e) => set("plan_id", e.target.value)}
          >
            {planes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}, {formatARS(p.precio)}
              </option>
            ))}
          </select>
        </Field>
        <ErrorNote>{err}</ErrorNote>
        {value.id && (
          <button
            type="button"
            className="btn btn-ghost btn-sm text-signal"
            onClick={remove}
          >
            Dar de baja
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Productos                                                           */
/* ------------------------------------------------------------------ */
export function ProductsSheet({ open, onClose, inline }) {
  const s = useStaff();
  const [edit, setEdit] = useState(null);
  useEffect(() => {
    if (open) setEdit(null);
  }, [open]);
  if (!open && !inline) return null;
  const back = () => setEdit(null);
  const form = edit && (
    <ProductForm
      value={edit}
      onBack={inline ? undefined : back}
      onClose={inline ? back : onClose}
      done={back}
    />
  );
  if (form && !inline) return form;
  const list = s.productos || [];
  return (
    <>
      <Frame inline={inline} onClose={onClose} title="Productos">
        <div className="space-y-4">
          <p className="text-ink2">
            Lo que vendés en el local. Con al menos uno visible, aparece el
            botón “Productos” en la web.
          </p>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              setEdit({
                nombre: "",
                descripcion: "",
                precio: "",
                stock: "",
                foto: "",
                activo: true,
              })
            }
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuevo producto
          </button>
          {list.length > 0 && (
            <ul className="card divide-y divide-line overflow-hidden">
              {list.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setEdit(p)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-paper ${p.activo ? "" : "opacity-50"}`}
                  >
                    {safePhoto(p.foto) ? (
                      <img
                        src={safePhoto(p.foto)}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-ctl object-cover"
                      />
                    ) : (
                      <span
                        className="h-12 w-12 shrink-0 rounded-ctl bg-sunk"
                        aria-hidden="true"
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">
                        {p.nombre}
                      </span>
                      <span
                        className={`block text-[14px] ${Number(p.stock) > 0 ? "text-ink3" : "font-semibold text-signal"}`}
                      >
                        {Number(p.stock) > 0
                          ? `${p.stock} en stock`
                          : "Sin stock"}
                        {p.activo ? "" : ", oculto"}
                      </span>
                    </span>
                    <span className="num text-[19px] font-semibold">
                      {formatARS(p.precio)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Frame>
      {inline && form}
    </>
  );
}

function ProductForm({ value, onBack, onClose, done }) {
  const s = useStaff();
  const [d, setD] = useState(value);
  const [err, setErr] = useState("");
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const nombre = cleanText(d.nombre, 60);
    if (nombre.length < 2) return setErr("Poné el nombre del producto.");
    if (!(Number(d.precio) > 0)) return setErr("Poné el precio.");
    if (d.foto && !safePhoto(d.foto))
      return setErr(
        "La foto tiene que ser un archivo de public/img, por ejemplo /img/pomada.webp.",
      );
    const r = await s.act.saveRow("productos", {
      ...d,
      nombre,
      descripcion: cleanText(d.descripcion, 160),
      precio: int(d.precio, 1, 10000000),
      stock: int(d.stock, 0, 99999),
      foto: safePhoto(d.foto) || "",
      activo: Boolean(d.activo),
    });
    if (r.ok) done();
  };
  const remove = async () => {
    const r = await s.act.deleteRow("productos", d.id, "Producto borrado.");
    if (r.ok) done();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      onBack={onBack}
      title={value.nombre || "Nuevo producto"}
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-4">
        <Field label="Nombre" id="pd-n">
          <input
            id="pd-n"
            className="field"
            maxLength={60}
            value={d.nombre}
            onChange={(e) => set("nombre", e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio" id="pd-p">
            <input id="pd-p" {...money(d.precio, (v) => set("precio", v))} />
          </Field>
          <Field label="Stock" id="pd-s">
            <input
              id="pd-s"
              className="field num !text-[20px]"
              inputMode="numeric"
              value={d.stock}
              onChange={(e) =>
                set("stock", e.target.value.replace(/\D/g, "").slice(0, 5))
              }
            />
          </Field>
        </div>
        <Field label="Descripción corta" id="pd-d">
          <input
            id="pd-d"
            className="field"
            maxLength={160}
            value={d.descripcion}
            onChange={(e) => set("descripcion", e.target.value)}
          />
        </Field>
        <Field
          label="Foto (archivo en public/img)"
          id="pd-f"
          hint="Ejemplo: /img/pomada.webp"
        >
          <input
            id="pd-f"
            className="field"
            maxLength={80}
            placeholder="/img/pomada.webp"
            value={d.foto || ""}
            onChange={(e) => set("foto", e.target.value)}
          />
        </Field>
        <Toggle
          label="Mostrar en la web"
          checked={d.activo}
          onChange={(v) => set("activo", v)}
        />
        <ErrorNote>{err}</ErrorNote>
        {d.id && (
          <button
            type="button"
            className="btn btn-ghost btn-sm text-signal"
            onClick={remove}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Borrar producto
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Reseñas en Google                                                   */
/* ------------------------------------------------------------------ */
export function ReviewsSheet({ open, onClose, inline }) {
  const s = useStaff();
  const [on, setOn] = useState(false);
  const [link, setLink] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!open && !inline) return;
    setOn(Boolean(s.config.resena_auto));
    setLink(s.config.link_resenas || "");
    setErr("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, inline]);
  if (!open && !inline) return null;
  const safe = safeReviewLink(link);
  const pedidas = s.bookings.filter(
    (b) =>
      b.resena_pedida_en &&
      b.resena_pedida_en.slice(0, 7) === s.today.slice(0, 7),
  ).length;
  const save = async () => {
    if (on && !safe)
      return setErr(
        "Pegá el link de reseñas de Google (empieza con https://g.page/ o https://maps.app.goo.gl/).",
      );
    const r = await s.act.saveConfig(
      { ...s.config, resena_auto: on, link_resenas: safe || "" },
      "Guardado.",
    );
    if (r.ok && !inline) onClose();
  };
  return (
    <Frame
      inline={inline}
      onClose={onClose}
      title="Reseñas en Google"
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar
        </button>
      }
    >
      <div className="space-y-5">
        <p className="text-ink2">
          Un rato después de cobrar, al cliente le llega un WhatsApp pidiéndole
          una reseña. Las reseñas quedan a nombre del local, no del barbero.
        </p>
        <Toggle
          label="Pedir reseña después de cada corte"
          checked={on}
          onChange={setOn}
        />
        <Field
          label="Link de reseñas de Google"
          id="rv-l"
          hint="En tu perfil de Google, tocá “Pedir reseñas” y copiá el link."
        >
          <input
            id="rv-l"
            className="field"
            type="url"
            maxLength={200}
            placeholder="https://g.page/r/…/review"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </Field>
        {on && safe && (
          <div>
            <p className="label">Así le llega</p>
            <p className="rounded-card rounded-tl-[4px] bg-brandSoft px-4 py-3 text-[15px] leading-relaxed">
              {messages.askReview({ cliente_nombre: "Tobías" }, s.config, safe)}
            </p>
          </div>
        )}
        <p className="text-[14px] text-ink3">
          Se pide una sola vez cada 4 meses por cliente. Este mes se pidieron{" "}
          {pedidas}.{mode === "demo" ? " En la demo el envío es simulado." : ""}
        </p>
        <ErrorNote>{err}</ErrorNote>
      </div>
    </Frame>
  );
}
