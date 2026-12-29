// Barberos: lo que trabajó cada uno en el período, y desde acá se suman y se editan.
import { useMemo, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { formatARS } from "../../lib/booking.js";
import { addDaysISO } from "../../lib/time.js";
import { uid } from "../../lib/validate.js";
import { Avatar, PRO_COLOR_IDS } from "../ui.jsx";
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
            tips: done.reduce((t, b) => t + (Number(b.propina) || 0), 0),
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

            <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4">
              <Metric label="Atendidos" value={r.atendidos} />
              <Metric label="Ticket promedio" value={formatARS(r.promedio)} />
              <Metric label="Propinas" value={formatARS(r.tips)} />
            </dl>
          </article>
        ))}
      </div>
      <ProSheet value={edit} onClose={() => setEdit(null)} />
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
