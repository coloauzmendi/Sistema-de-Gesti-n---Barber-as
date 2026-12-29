// Barberos: lo que trabajó cada uno en el período, y desde acá se suman y se editan.
import { useMemo, useState } from "react";
import { KeyRound, Pencil, Plus } from "lucide-react";
import { formatARS } from "../../lib/booking.js";
import { addDaysISO } from "../../lib/time.js";
import { uid } from "../../lib/validate.js";
import { Avatar, ErrorNote, PRO_COLOR_IDS, Sheet } from "../ui.jsx";
import { useStaff } from "./context.js";
import { ProSheet, workDays } from "./Settings.jsx";

const PERIODS = [
  ["mes", "Este mes"],
  ["pasado", "Mes pasado"],
  ["90", "Últimos 3 meses"],
];

function rangeFor(period, today) {
  const first = `${today.slice(0, 7)}-01`;
  if (period === "mes") return { from: first, to: today };
  if (period === "pasado") {
    const to = addDaysISO(first, -1);
    return { from: `${to.slice(0, 7)}-01`, to };
  }
  return { from: addDaysISO(today, -89), to: today };
}

const amount = (b) =>
  (Number(b.cobrado ?? b.precio) || 0) + (Number(b.propina) || 0);

export default function Team() {
  const s = useStaff();
  const [period, setPeriod] = useState("mes");
  const [edit, setEdit] = useState(null);
  const [accessFor, setAccessFor] = useState(null);
  const access = (id) => (s.accesos || []).find((a) => a.barbero_id === id);
  const { from, to } = rangeFor(period, s.today);

  const rows = useMemo(
    () =>
      s.barbers
        .map((p) => {
          const done = s.bookings.filter(
            (b) =>
              b.barbero_id === p.id &&
              b.fecha >= from &&
              b.fecha <= to &&
              b.estado === "completado",
          );
          const total = done.reduce((t, b) => t + amount(b), 0);
          return {
            p,
            total,
            atendidos: done.length,
            promedio: done.length ? Math.round(total / done.length) : 0,
          };
        })
        .sort(
          (a, b) =>
            Number(b.p.activo) - Number(a.p.activo) || b.total - a.total,
        ),
    [s.bookings, s.barbers, from, to],
  );
  const best = Math.max(1, ...rows.map((r) => r.total));

  const addNew = () =>
    setEdit({
      id: uid("brb"),
      nombre: "",
      iniciales: "",
      especialidad: "",
      foto: "",
      telefono: "",
      color: PRO_COLOR_IDS[s.barbers.length % PRO_COLOR_IDS.length],
      activo: true,
      orden: s.barbers.length + 1,
      comision_pct: 0,
      horarios: s.barbers[0]?.horarios || {},
    });

  return (
    <section aria-labelledby="tm-h" className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 id="tm-h" className="mr-auto text-[34px] leading-none">
          {s.words.Pros}
        </h1>
        <div
          className="flex rounded-full border border-line bg-card p-1"
          role="group"
          aria-label="Período"
        >
          {PERIODS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={period === id}
              onClick={() => setPeriod(id)}
              className={`min-h-9 rounded-full px-3 text-[14px] font-semibold transition-colors sm:px-4 sm:text-[15px] ${period === id ? "bg-ink text-paper" : "text-ink2 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={addNew}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Sumar {s.words.pro}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
        {rows.map((r) => (
          <article
            key={r.p.id}
            className={`card p-5 ${r.p.activo ? "" : "opacity-60"}`}
          >
            <div className="flex items-center gap-3">
              <Avatar pro={r.p} size={52} />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[22px] leading-tight">
                  {r.p.nombre}
                </h2>
                <p className="truncate text-[14px] text-ink3">
                  {r.p.activo
                    ? workDays(r.p.horarios)
                    : "No atiende, oculto en la web"}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm !w-10 !p-0"
                aria-label={`Editar a ${r.p.nombre}`}
                title="Editar"
                onClick={() => setEdit(r.p)}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5">
              <p className="text-[14px] text-ink3">Facturó</p>
              <p className="num mt-0.5 text-[34px] font-bold leading-none">
                {formatARS(r.total)}
              </p>
              <div
                className="mt-3 h-2 overflow-hidden rounded-full bg-sunk"
                aria-hidden="true"
              >
                <div
                  className="h-full origin-left rounded-full transition-transform duration-500"
                  style={{
                    transform: `scaleX(${r.total / best})`,
                    background: `rgb(var(--pro-${r.p.color || "pine"}))`,
                  }}
                />
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
              <Metric label="Atendidos" value={r.atendidos} />
              <Metric label="Ticket promedio" value={formatARS(r.promedio)} />
            </dl>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
              <p className="flex min-w-0 items-center gap-2 text-[14px] text-ink2">
                <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                {access(r.p.id)
                  ? "Entra a la agenda con su usuario"
                  : "Sin usuario para la agenda"}
              </p>
              <button
                type="button"
                className="btn btn-ghost btn-sm shrink-0"
                onClick={() => setAccessFor(r.p)}
              >
                {access(r.p.id) ? "Administrar" : "Darle acceso"}
              </button>
            </div>
          </article>
        ))}
      </div>
      <ProSheet value={edit} onClose={() => setEdit(null)} />
      <AccessSheet
        pro={accessFor}
        has={Boolean(accessFor && access(accessFor.id))}
        onClose={() => setAccessFor(null)}
      />
    </section>
  );
}

function Metric({ label, value }) {
  return (
    <div>
      <dt className="text-[13px] leading-tight text-ink3">{label}</dt>
      <dd className="num mt-1 text-[19px] font-semibold leading-tight">
        {value}
      </dd>
    </div>
  );
}

/** Una contraseña al azar fácil de dictar: palabras simples y números, sin letras que se confunden. */
function suggestPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyz";
  const r = crypto.getRandomValues(new Uint32Array(12));
  const letters = Array.from(r.slice(0, 8), (n) => abc[n % abc.length]).join(
    "",
  );
  const digits = Array.from(r.slice(8), (n) => n % 10).join("");
  return `${letters.slice(0, 4)}-${letters.slice(4)}-${digits}`;
}

/** Darle a un barbero su usuario para la agenda: ve solo sus turnos y su caja. */
function AccessSheet({ pro, has, onClose }) {
  const s = useStaff();
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [step, setStep] = useState("main");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  const open = Boolean(pro);
  const reset = () => {
    setEmail("");
    setClave(suggestPassword());
    setStep(has ? "main" : "crear");
    setErr("");
    setDone(null);
  };
  // Al abrir, arranca de cero
  const [lastId, setLastId] = useState(null);
  if (open && pro.id !== lastId) {
    setLastId(pro.id);
    reset();
  }
  if (!open) return null;

  const call = async (accion) => {
    setErr("");
    setBusy(true);
    const r = await s.act.manageAccess({
      accion,
      barbero_id: pro.id,
      email: email.trim(),
      clave,
    });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    if (accion === "quitar") return onClose();
    setDone({ email: email.trim(), clave });
  };
  const first = pro.nombre.split(" ")[0];

  if (done)
    return (
      <Sheet open onClose={onClose} title="Listo">
        <div className="space-y-4">
          <p>
            Pasale estos datos a {first}. Entra desde la web, en <b>Ingresar</b>
            .
          </p>
          <div className="rounded-ctl bg-sunk p-4 text-[16px]">
            {done.email && (
              <p>
                Correo: <b>{done.email}</b>
              </p>
            )}
            <p>
              Contraseña: <b className="num">{done.clave}</b>
            </p>
          </div>
          <p className="text-[14px] text-ink3">
            Por seguridad, la contraseña no se vuelve a mostrar.
          </p>
          <button
            type="button"
            className="btn btn-primary w-full"
            onClick={onClose}
          >
            Listo
          </button>
        </div>
      </Sheet>
    );

  return (
    <Sheet open onClose={onClose} title={`Acceso de ${first}`}>
      <div className="space-y-4">
        {step === "main" && (
          <>
            <p className="text-ink2">
              {first} ya entra a la agenda con su usuario. Ve solo sus turnos.
            </p>
            <div className="grid gap-2">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setClave(suggestPassword());
                  setStep("clave");
                }}
              >
                Cambiarle la contraseña
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => setStep("quitar")}
              >
                Quitarle el acceso
              </button>
            </div>
          </>
        )}
        {step === "quitar" && (
          <div className="rounded-ctl bg-signalSoft p-3">
            <p className="font-semibold text-signal">
              ¿Quitarle el acceso a {first}? No va a poder entrar más a la
              agenda.
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={busy}
                onClick={() => call("quitar")}
              >
                Sí, quitar
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setStep("main")}
              >
                No
              </button>
            </div>
          </div>
        )}
        {(step === "crear" || step === "clave") && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              call(step);
            }}
          >
            {step === "crear" && (
              <p className="text-ink2">
                Con su usuario, {first} ve solo sus turnos y lo que facturó.
              </p>
            )}
            {step === "crear" && (
              <div>
                <label className="label" htmlFor="ac-mail">
                  Correo de {first}
                </label>
                <input
                  id="ac-mail"
                  className="field"
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            )}
            <div>
              <label className="label" htmlFor="ac-pass">
                Contraseña
              </label>
              <input
                id="ac-pass"
                className="field num"
                autoComplete="new-password"
                maxLength={72}
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                required
              />
              <p className="mt-1 text-[14px] text-ink3">
                Te dejamos una al azar. Puede cambiarla, pero con al menos 10
                caracteres, letras y números.
              </p>
            </div>
            <ErrorNote>{err}</ErrorNote>
            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={busy}
            >
              {busy
                ? "Guardando…"
                : step === "crear"
                  ? "Crear su usuario"
                  : "Cambiar la contraseña"}
            </button>
          </form>
        )}
        {step !== "crear" && step !== "clave" && <ErrorNote>{err}</ErrorNote>}
      </div>
    </Sheet>
  );
}
