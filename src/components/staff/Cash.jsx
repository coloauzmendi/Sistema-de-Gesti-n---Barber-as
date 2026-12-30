import { useMemo, useState } from "react";
import {
  Banknote,
  CalendarRange,
  CreditCard,
  Download,
  Landmark,
  Minus,
  Plus,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Smartphone,
  Trash2,
} from "lucide-react";
import {
  formatARS,
  keptDeposit,
  PAY_METHODS,
  STATUS,
} from "../../lib/booking.js";
import { exportCsv } from "../../lib/links.js";
import {
  addDaysISO,
  DAY_SHORT,
  DAY_LONG,
  diffDays,
  fmtDayLong,
  parseISO,
} from "../../lib/time.js";
import { cleanText } from "../../lib/validate.js";
import { Avatar, ErrorNote, Sheet } from "../ui.jsx";
import { useStaff, useWide } from "./context.js";

const PERIODS = [
  ["hoy", "Hoy", "ayer"],
  ["semana", "7 días", "los 7 días anteriores"],
  ["mes", "Mes", "el mes pasado"],
];
const METHOD_ICON = {
  efectivo: Banknote,
  transferencia: Landmark,
  tarjeta: CreditCard,
  mercadopago: Smartphone,
};
// Las señas entran solas por Mercado Pago: no es una forma de pago que se elija a mano
const CASH_METHODS = [
  ...PAY_METHODS,
  { id: "mercadopago", label: "Mercado Pago" },
];

const amount = (b) => Number(b.cobrado ?? b.precio) || 0;
const tip = (b) => Number(b.propina) || 0;

function rangeFor(period, today, custom) {
  if (period === "rango") {
    // Fechas elegidas a mano, contra la misma cantidad de días justo antes
    const len = diffDays(custom.from, custom.to) + 1;
    return {
      from: custom.from,
      to: custom.to,
      prevFrom: addDaysISO(custom.from, -len),
      prevTo: addDaysISO(custom.from, -1),
    };
  }
  if (period === "hoy")
    return {
      from: today,
      to: today,
      prevFrom: addDaysISO(today, -1),
      prevTo: addDaysISO(today, -1),
    };
  if (period === "semana") {
    // Los últimos 7 días (un lunes no queda vacío) contra los 7 anteriores
    const from = addDaysISO(today, -6);
    return {
      from,
      to: today,
      prevFrom: addDaysISO(from, -7),
      prevTo: addDaysISO(today, -7),
    };
  }
  const from = `${today.slice(0, 7)}-01`;
  const prevFrom = `${addDaysISO(from, -1).slice(0, 7)}-01`;
  // El mes pasado hasta el mismo día (o su último día)
  const prevEnd = addDaysISO(from, -1);
  const sameDay = `${prevFrom.slice(0, 8)}${today.slice(8)}`;
  return {
    from,
    to: today,
    prevFrom,
    prevTo: sameDay < prevEnd ? sameDay : prevEnd,
  };
}

export default function Cash() {
  const s = useStaff();
  const wide = useWide();
  const [period, setPeriod] = useState("hoy");
  const [custom, setCustom] = useState(() => ({
    from: `${s.today.slice(0, 7)}-01`,
    to: s.today,
  }));
  const [focusDay, setFocusDay] = useState(null);
  const [sheet, setSheet] = useState(null); // "venta" | "gasto"
  const sellable = (s.productos || []).filter((p) => p.activo);
  const { from, to, prevFrom, prevTo } = rangeFor(period, s.today, custom);
  const compareLabel =
    PERIODS.find((p) => p[0] === period)?.[2] || "los días anteriores";

  // Toda la plata que entró, en una sola lista: turnos cobrados, productos vendidos y abonos.
  // Ventas, abonos y gastos son solo del dueño.
  const entries = useMemo(() => {
    const list = s.bookings
      .filter((b) => b.estado === "completado")
      .map((b) => ({
        id: b.id,
        fecha: b.fecha,
        hora: b.hora_inicio,
        monto: amount(b) + tip(b),
        metodo: b.pago_metodo || "efectivo",
        tipo: "turno",
        concepto: b.servicio_nombre,
        detalle: `${b.cliente_nombre}, con ${String(s.pro(b.barbero_id)?.nombre || "").split(" ")[0]}`,
        b,
      }));
    if (s.isAdmin) {
      // No vino: la seña que pagó queda para el local
      s.bookings.forEach((b) => {
        const monto = keptDeposit(b);
        if (monto)
          list.push({
            id: b.id,
            fecha: b.fecha,
            hora: b.hora_inicio,
            monto,
            metodo: "mercadopago",
            tipo: "sena",
            concepto: `Seña de ${b.servicio_nombre}`,
            detalle: `${b.cliente_nombre}, no vino`,
          });
      });
      (s.ventas || []).forEach((v) =>
        list.push({
          id: v.id,
          fecha: v.fecha,
          monto: v.cantidad * v.precio_unit,
          metodo: v.metodo,
          tipo: "producto",
          concepto: v.nombre || "Producto",
          detalle: `${v.cantidad} ${v.cantidad === 1 ? "unidad" : "unidades"}`,
        }),
      );
      (s.pagos_abono || []).forEach((p) => {
        const who = (s.abonados || []).find((a) => a.id === p.abonado_id);
        const plan = who && (s.planes || []).find((x) => x.id === who.plan_id);
        list.push({
          id: p.id,
          fecha: p.fecha,
          monto: Number(p.monto) || 0,
          metodo: p.metodo,
          tipo: "abono",
          concepto: plan?.nombre || "Abono",
          detalle: who?.nombre || "",
        });
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.bookings, s.ventas, s.pagos_abono, s.abonados, s.planes, s.isAdmin]);

  const r = useMemo(() => {
    const within = (e, a, z) => e.fecha >= a && e.fecha <= z;
    const inRange = s.bookings.filter((b) => b.fecha >= from && b.fecha <= to);
    const money = entries.filter((e) => within(e, from, to));
    const done = money.filter((e) => e.tipo === "turno").map((e) => e.b);
    const sum = (l) => l.reduce((t, e) => t + e.monto, 0);
    const total = sum(money);
    const tips = done.reduce((t, b) => t + tip(b), 0);
    const prev = sum(entries.filter((e) => within(e, prevFrom, prevTo)));
    const byMethod = CASH_METHODS.map((m) => {
      const list = money.filter((e) => e.metodo === m.id && e.monto > 0);
      return { ...m, n: list.length, total: sum(list) };
    }).filter((m) => m.id !== "mercadopago" || m.n);
    const byType = {
      turno: sum(money.filter((e) => ["turno", "sena"].includes(e.tipo))),
      producto: sum(money.filter((e) => e.tipo === "producto")),
      abono: sum(money.filter((e) => e.tipo === "abono")),
    };
    const byPro = s.barbers
      .map((p) => {
        const mine = done.filter((b) => b.barbero_id === p.id);
        return {
          p,
          n: mine.length,
          total: mine.reduce((t, b) => t + amount(b) + tip(b), 0),
        };
      })
      .filter((x) => x.n)
      .sort((a, b) => b.total - a.total);
    const days = Array.from({ length: diffDays(from, to) + 1 }, (_, i) => {
      const iso = addDaysISO(from, i);
      return {
        iso,
        total: sum(money.filter((e) => e.fecha === iso)),
        gasto: s.isAdmin
          ? (s.gastos || [])
              .filter((g) => g.fecha === iso)
              .reduce((t, g) => t + (Number(g.monto) || 0), 0)
          : 0,
      };
    });
    const gastos = s.isAdmin
      ? (s.gastos || [])
          .filter((g) => g.fecha >= from && g.fecha <= to)
          .sort((a, b) => b.fecha.localeCompare(a.fecha))
      : [];
    const noShow = inRange.filter((b) => b.estado === "no_asistio");
    const pending = inRange.filter(
      (b) =>
        b.fecha === s.today && ["confirmado", "en_silla"].includes(b.estado),
    );
    const paidTurns = done.filter((b) => amount(b) > 0);
    return {
      money,
      inRange,
      done,
      total,
      tips,
      prev,
      byMethod,
      byType,
      byPro,
      days,
      gastos,
      gastado: gastos.reduce((t, g) => t + (Number(g.monto) || 0), 0),
      avg: paidTurns.length
        ? Math.round(
            paidTurns.reduce((t, b) => t + amount(b), 0) / paidTurns.length,
          )
        : 0,
      lost: noShow.reduce(
        (t, b) => t + (Number(b.precio) || 0) - keptDeposit(b),
        0,
      ),
      noShows: noShow.length,
      toCome: pending.reduce((t, b) => t + (Number(b.precio) || 0), 0),
    };
  }, [
    entries,
    s.bookings,
    s.barbers,
    s.gastos,
    s.isAdmin,
    from,
    to,
    prevFrom,
    prevTo,
    s.today,
  ]);

  const change =
    r.prev > 0 ? Math.round(((r.total - r.prev) / r.prev) * 100) : null;
  const maxMethod = Math.max(1, ...r.byMethod.map((m) => m.total));
  const maxDay = Math.max(1, ...r.days.map((d) => d.total));
  const shown = focusDay && r.days.find((d) => d.iso === focusDay);

  const download = () => {
    exportCsv(
      [
        [
          "Fecha",
          "Hora",
          "Cliente",
          "Teléfono",
          "Profesional",
          "Servicio",
          "Precio",
          "Cobrado",
          "Propina",
          "Pago",
          "Estado",
          "Origen",
        ],
        ...r.inRange.map((b) => [
          b.fecha,
          b.hora_inicio,
          b.cliente_nombre,
          b.cliente_telefono,
          s.pro(b.barbero_id)?.nombre || "",
          b.servicio_nombre,
          b.precio,
          b.cobrado ?? (keptDeposit(b) || ""),
          b.propina || 0,
          b.pago_metodo || (keptDeposit(b) ? "mercadopago" : ""),
          STATUS[b.estado]?.label || b.estado,
          b.origen,
        ]),
      ],
      `caja-${from}-a-${to}.csv`,
    );
  };

  if (wide)
    return (
      <CashDesk
        {...{
          entries,
          r,
          period,
          custom,
          from,
          to,
          change,
          compareLabel,
          sellable,
          download,
        }}
        onPeriod={(id) => {
          setPeriod(id);
          setFocusDay(null);
        }}
        onCustom={setCustom}
        onSheet={setSheet}
        sheet={sheet}
      />
    );

  return (
    <section aria-labelledby="pl-h" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 id="pl-h" className="text-[34px] leading-none sm:text-[40px]">
          Caja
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
              onClick={() => {
                setPeriod(id);
                setFocusDay(null);
              }}
              className={`min-h-9 rounded-full px-4 text-[15px] font-semibold transition-colors ${period === id ? "bg-ink text-paper" : "text-ink2 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Lo que se juntó */}
      <div className="rounded-card bg-accent p-5 text-onAccent sm:p-6">
        <p className="text-[15px] text-onAccent/70">
          {s.isAdmin ? "Se juntó" : "Juntaste"}
        </p>
        <p className="num mt-1 text-[48px] font-bold leading-none sm:text-[60px]">
          {formatARS(r.total)}
        </p>
        <p className="mt-3 text-[15px] text-onAccent/80">
          {r.done.length}{" "}
          {r.done.length === 1 ? "turno cobrado" : "turnos cobrados"}
          {change !== null && (
            <>
              {", "}
              <span
                className={
                  change >= 0
                    ? "font-semibold text-glow"
                    : "font-semibold text-onAccent"
                }
              >
                {change >= 0 ? "+" : ""}
                {change} %
              </span>{" "}
              que {compareLabel}
            </>
          )}
          .
        </p>
        {period === "hoy" && r.toCome > 0 && (
          <p className="mt-1 text-[15px] text-onAccent/60">
            Con los turnos que quedan hoy entran {formatARS(r.toCome)} más.
          </p>
        )}
        {s.isAdmin && (r.byType.producto > 0 || r.byType.abono > 0) && (
          <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-onAccent/15 pt-3">
            {[
              ["Turnos", r.byType.turno],
              ["Productos", r.byType.producto],
              ["Abonos", r.byType.abono],
            ].map(([label, v]) => (
              <div key={label}>
                <dt className="text-[13px] text-onAccent/60">{label}</dt>
                <dd className="num text-[18px] font-semibold">
                  {formatARS(v)}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {s.isAdmin && (
          <div className="mt-4 flex items-end justify-between gap-3 border-t border-onAccent/15 pt-3">
            <div>
              <p className="text-[13px] text-onAccent/60">Gastos</p>
              <p className="num text-[18px] font-semibold">
                {formatARS(r.gastado)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[13px] text-onAccent/60">Te quedó</p>
              <p
                className={`num text-[28px] font-bold leading-none ${r.total - r.gastado >= 0 ? "text-glow" : "text-onAccent"}`}
              >
                {formatARS(r.total - r.gastado)}
              </p>
            </div>
          </div>
        )}
      </div>

      {(sellable.length > 0 || s.isAdmin) && (
        <div className="grid grid-cols-2 gap-2">
          {sellable.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setSheet("venta")}
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Vender
            </button>
          )}
          {s.isAdmin && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setSheet("gasto")}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
              Cargar gasto
            </button>
          )}
        </div>
      )}

      {/* Números chicos */}
      <dl className="grid grid-cols-3 gap-2">
        <Mini label="Promedio por turno" value={formatARS(r.avg)} />
        <Mini label="Propinas" value={formatARS(r.tips)} />
        <Mini
          label={r.noShows === 1 ? "1 no vino" : `${r.noShows} no vinieron`}
          value={formatARS(r.lost)}
          warn={r.lost > 0}
        />
      </dl>

      {/* Formas de pago */}
      <div className="card p-4 sm:p-5">
        <h2 className="text-[22px]">Cómo te pagaron</h2>
        <ul className="mt-4 space-y-4">
          {r.byMethod.map((m) => {
            const Icon = METHOD_ICON[m.id] || Banknote;
            const pct = r.total ? Math.round((m.total / r.total) * 100) : 0;
            return (
              <li key={m.id}>
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sunk text-ink2">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-tight">
                      {m.label}
                    </span>
                    <span className="block text-[14px] text-ink3">
                      {m.n} {m.n === 1 ? "pago" : "pagos"}, {pct} %
                    </span>
                  </span>
                  <span className="num text-[21px] font-semibold">
                    {formatARS(m.total)}
                  </span>
                </div>
                <div
                  className="ml-12 mt-2 h-2 overflow-hidden rounded-full bg-sunk"
                  aria-hidden="true"
                >
                  <div
                    className="h-full origin-left rounded-full bg-brand transition-transform duration-500"
                    style={{ transform: `scaleX(${m.total / maxMethod})` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Día por día */}
      {period !== "hoy" && (
        <div className="card p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[22px]">Día por día</h2>
            <p className="text-right text-[14px] text-ink2" aria-live="polite">
              {shown ? (
                <>
                  {fmtDayLong(shown.iso)}:{" "}
                  <b className="num text-[17px] text-ink">
                    {formatARS(shown.total)}
                  </b>
                </>
              ) : (
                "Tocá una barra"
              )}
            </p>
          </div>
          <div
            className="mt-4 flex h-40 items-end gap-[2px]"
            role="list"
            aria-label="Caja por día"
          >
            {r.days.map((d) => {
              const dt = parseISO(d.iso);
              const sel = focusDay === d.iso;
              return (
                <button
                  key={d.iso}
                  type="button"
                  role="listitem"
                  onClick={() => setFocusDay(sel ? null : d.iso)}
                  onMouseEnter={() => setFocusDay(d.iso)}
                  aria-label={`${fmtDayLong(d.iso)}: ${formatARS(d.total)}`}
                  className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                >
                  <span
                    className={`block w-full max-w-[36px] rounded-t-[4px] transition-colors ${sel ? "bg-ink" : d.total ? "bg-brand group-hover:bg-ink" : "bg-line"}`}
                    style={{
                      height: `${Math.max(2, (d.total / maxDay) * 100)}%`,
                    }}
                  />
                  {r.days.length <= 7 && (
                    <span
                      className={`text-[12px] ${sel ? "font-semibold text-ink" : "text-ink3"}`}
                    >
                      {DAY_SHORT[dt.getUTCDay()]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {r.days.length > 7 && (
            <div
              className="mt-1 flex justify-between text-[12px] text-ink3"
              aria-hidden="true"
            >
              <span>1</span>
              <span>
                {parseISO(r.days[r.days.length - 1].iso).getUTCDate()}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Gastos */}
      {s.isAdmin && (
        <div className="card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[22px]">Gastos</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSheet("gasto")}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Cargar
            </button>
          </div>
          {r.gastos.length ? (
            <ul className="mt-2 divide-y divide-line">
              {r.gastos.map((g) => (
                <li key={g.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {g.concepto}
                    </span>
                    <span className="block text-[14px] text-ink3">
                      {fmtDayLong(g.fecha)}
                    </span>
                  </span>
                  <span className="num text-[19px] font-semibold">
                    {formatARS(g.monto)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm !w-10 !p-0"
                    aria-label={`Borrar ${g.concepto}`}
                    onClick={() =>
                      s.act.deleteRow("gastos", g.id, "Gasto borrado.")
                    }
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[15px] text-ink3">
              Sin gastos en este período.
            </p>
          )}
        </div>
      )}

      {/* Por barbero */}
      {s.isAdmin && r.byPro.length > 0 && (
        <div className="card p-4 sm:p-5">
          <h2 className="text-[22px]">Por {s.words.pro}</h2>
          <ul className="mt-2 divide-y divide-line">
            {r.byPro.map(({ p, n, total }) => (
              <li key={p.id} className="flex items-center gap-3 py-3">
                <Avatar pro={p} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {p.nombre}
                  </span>
                  <span className="block text-[14px] text-ink3">
                    {n} {n === 1 ? "turno" : "turnos"}
                  </span>
                </span>
                <span className="num text-[21px] font-semibold">
                  {formatARS(total)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {s.isAdmin && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={download}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Descargar planilla
        </button>
      )}
      {s.isAdmin && <YearChart entries={entries} />}
      <SaleSheet
        open={sheet === "venta"}
        products={sellable}
        onClose={() => setSheet(null)}
      />
      <ExpenseSheet open={sheet === "gasto"} onClose={() => setSheet(null)} />
    </section>
  );
}

const MONTHS_SHORT = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
/** "29 dic" */
const fmtShortDate = (iso) => {
  const d = parseISO(iso);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
};

const TYPE_LABEL = {
  turno: "Turno",
  sena: "Seña",
  producto: "Producto",
  abono: "Abono",
  gasto: "Gasto",
};

/** Caja en la computadora: todo a la vista en una pantalla. */
function CashDesk({
  entries,
  r,
  period,
  custom,
  from,
  to,
  change,
  compareLabel,
  sellable,
  download,
  onPeriod,
  onCustom,
  onSheet,
  sheet,
}) {
  const s = useStaff();
  const [hover, setHover] = useState(null);
  const [filter, setFilter] = useState("todo"); // todo | ingresos | gastos
  const net = r.total - r.gastado;
  // La escala la marcan los ingresos: un gasto grande (el alquiler) llega al tope y su monto se ve al pasar el mouse.
  const maxDay = Math.max(1, ...r.days.map((d) => d.total));
  const shown = hover && r.days.find((d) => d.iso === hover);
  const multiDay = r.days.length > 1;

  const moves = [
    ...r.money.map((e) => ({ ...e, signo: 1 })),
    ...r.gastos.map((g) => ({
      id: g.id,
      fecha: g.fecha,
      monto: Number(g.monto) || 0,
      tipo: "gasto",
      concepto: g.concepto,
      detalle: "",
      signo: -1,
      g,
    })),
  ]
    .filter(
      (m) =>
        filter === "todo" ||
        (filter === "ingresos" ? m.signo > 0 : m.signo < 0),
    )
    .sort(
      (a, b) =>
        b.fecha.localeCompare(a.fecha) ||
        String(b.hora || "").localeCompare(String(a.hora || "")),
    );

  const kpis = [
    {
      label: s.isAdmin ? "Ingresos" : "Juntaste",
      value: formatARS(r.total),
      sub:
        change !== null
          ? `${change >= 0 ? "+" : ""}${change} % que ${compareLabel}`
          : null,
      good: change !== null && change >= 0,
    },
    ...(s.isAdmin
      ? [
          {
            label: "Gastos",
            value: formatARS(r.gastado),
            sub: `${r.gastos.length} ${r.gastos.length === 1 ? "gasto" : "gastos"}`,
          },
          { label: "Te quedó", value: formatARS(net), strong: true },
        ]
      : []),
    {
      label: "Turnos cobrados",
      value: String(r.done.length),
      sub: `Promedio ${formatARS(r.avg)}, propinas ${formatARS(r.tips)}`,
    },
    {
      label: r.noShows === 1 ? "1 no vino" : `${r.noShows} no vinieron`,
      value: formatARS(r.lost),
      sub:
        period === "hoy" && r.toCome > 0
          ? `Entran ${formatARS(r.toCome)} más hoy`
          : "Lo que se perdió",
      warn: r.lost > 0,
    },
  ];

  return (
    <section aria-labelledby="pl-h" className="space-y-5">
      {/* Barra de arriba */}
      <div className="flex flex-wrap items-center gap-3">
        <h1 id="pl-h" className="mr-auto text-[34px] leading-none">
          Caja
        </h1>
        <div
          className="flex rounded-full border border-line bg-card p-1"
          role="group"
          aria-label="Período"
        >
          {[...PERIODS, ["rango", "Elegir fechas"]].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={period === id}
              onClick={() => onPeriod(id)}
              className={`flex min-h-9 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold transition-colors ${period === id ? "bg-ink text-paper" : "text-ink2 hover:text-ink"}`}
            >
              {id === "rango" && (
                <CalendarRange className="h-4 w-4" aria-hidden="true" />
              )}
              {label}
            </button>
          ))}
        </div>
        {period === "rango" && (
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="cj-from">
              Desde
            </label>
            <input
              id="cj-from"
              type="date"
              className="field !min-h-11 !w-auto !py-1.5"
              max={custom.to}
              value={custom.from}
              onChange={(e) =>
                e.target.value && onCustom({ ...custom, from: e.target.value })
              }
            />
            <span className="text-ink3">a</span>
            <label className="sr-only" htmlFor="cj-to">
              Hasta
            </label>
            <input
              id="cj-to"
              type="date"
              className="field !min-h-11 !w-auto !py-1.5"
              min={custom.from}
              max={s.today}
              value={custom.to}
              onChange={(e) =>
                e.target.value && onCustom({ ...custom, to: e.target.value })
              }
            />
          </div>
        )}
        {sellable.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onSheet("venta")}
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Vender
          </button>
        )}
        {s.isAdmin && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onSheet("gasto")}
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
            Cargar gasto
          </button>
        )}
      </div>
      <p className="-mt-2 text-[15px] text-ink3">
        {from === to
          ? fmtDayLong(from)
          : `Del ${fmtDayLong(from).toLowerCase()} al ${fmtDayLong(to).toLowerCase()}`}
      </p>

      {/* Números del período */}
      <dl
        className="grid gap-3"
        style={{
          gridTemplateColumns: `repeat(${kpis.length}, minmax(0, 1fr))`,
        }}
      >
        {kpis.map((k) => (
          <div
            key={k.label}
            className={`rounded-card p-4 ${k.strong ? "bg-accent text-onAccent" : "card"}`}
          >
            <dt
              className={`text-[14px] ${k.strong ? "text-onAccent/70" : "text-ink3"}`}
            >
              {k.label}
            </dt>
            <dd
              className={`num mt-1 text-[30px] font-bold leading-none ${k.strong ? (net >= 0 ? "text-glow" : "") : k.warn ? "text-signal" : ""}`}
            >
              {k.value}
            </dd>
            {k.sub && (
              <dd
                className={`mt-2 text-[13px] ${k.strong ? "text-onAccent/60" : k.good ? "font-semibold text-brand" : "text-ink3"}`}
              >
                {k.sub}
              </dd>
            )}
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-3 gap-5">
        {/* Por día: ingresos y gastos */}
        {multiDay && (
          <div className="card col-span-2 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-[22px]">Día por día</h2>
              <div className="flex items-center gap-4 text-[14px] text-ink2">
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 rounded-[3px] bg-brand"
                    aria-hidden="true"
                  />
                  Ingresos
                </span>
                {s.isAdmin && (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 rounded-[3px] bg-ink3"
                      aria-hidden="true"
                    />
                    Gastos
                  </span>
                )}
              </div>
            </div>
            <p className="mt-1 h-6 text-[14px] text-ink2" aria-live="polite">
              {shown ? (
                <>
                  {fmtDayLong(shown.iso)}: entró{" "}
                  <b className="num text-ink">{formatARS(shown.total)}</b>
                  {s.isAdmin && shown.gasto > 0 && (
                    <>
                      , salió{" "}
                      <b className="num text-ink">{formatARS(shown.gasto)}</b>
                    </>
                  )}
                </>
              ) : (
                "Pasá el mouse por una barra para ver el día."
              )}
            </p>
            <div
              className="relative mt-3 flex h-56 items-end gap-[3px] border-b border-line"
              role="list"
              aria-label="Caja por día"
              onMouseLeave={() => setHover(null)}
            >
              {r.days.map((d) => {
                const on = hover === d.iso;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    role="listitem"
                    onMouseEnter={() => setHover(d.iso)}
                    onFocus={() => setHover(d.iso)}
                    aria-label={`${fmtDayLong(d.iso)}: entró ${formatARS(d.total)}${d.gasto ? `, salió ${formatARS(d.gasto)}` : ""}`}
                    className={`flex h-full min-w-0 flex-1 items-end justify-center gap-[2px] rounded-t-[4px] transition-colors ${on ? "bg-sunk" : ""}`}
                  >
                    <span
                      className="block w-full max-w-[22px] rounded-t-[4px] bg-brand"
                      style={{
                        height: `${Math.max(d.total ? 2 : 0, (d.total / maxDay) * 100)}%`,
                      }}
                    />
                    {s.isAdmin && d.gasto > 0 && (
                      <span
                        className="block w-full max-w-[22px] rounded-t-[4px] bg-ink3"
                        style={{
                          height: `${Math.min(100, Math.max(2, (d.gasto / maxDay) * 100))}%`,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div
              className="mt-1.5 flex gap-[3px] text-[12px] text-ink3"
              aria-hidden="true"
            >
              {r.days.map((d, i) => {
                const dt = parseISO(d.iso);
                const showIt =
                  r.days.length <= 14 ||
                  i === 0 ||
                  i === r.days.length - 1 ||
                  dt.getUTCDay() === 1;
                return (
                  <span key={d.iso} className="min-w-0 flex-1 text-center">
                    {showIt
                      ? r.days.length <= 7
                        ? `${DAY_SHORT[dt.getUTCDay()]} ${dt.getUTCDate()}`
                        : dt.getUTCDate()
                      : ""}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Cómo te pagaron y de dónde vino */}
        <div
          className={`card self-start p-5 ${multiDay ? "" : "col-start-3 row-start-1"}`}
        >
          <h2 className="text-[22px]">Cómo te pagaron</h2>
          <ul className="mt-4 space-y-4">
            {r.byMethod.map((m) => {
              const Icon = METHOD_ICON[m.id] || Banknote;
              const pct = r.total ? Math.round((m.total / r.total) * 100) : 0;
              return (
                <li key={m.id}>
                  <div className="flex items-center gap-3">
                    <Icon
                      className="h-[18px] w-[18px] shrink-0 text-ink3"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {m.label}
                    </span>
                    <span className="num shrink-0 text-right text-[18px] font-semibold">
                      {formatARS(m.total)}
                    </span>
                  </div>
                  <div className="ml-[30px] mt-2 flex items-center gap-3">
                    <div
                      className="h-2 flex-1 overflow-hidden rounded-full bg-sunk"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full origin-left rounded-full bg-brand transition-transform duration-500"
                        style={{
                          transform: `scaleX(${r.total ? m.total / r.total : 0})`,
                        }}
                      />
                    </div>
                    <span className="num w-11 shrink-0 text-right text-[13px] text-ink3">
                      {pct} %
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
          {s.isAdmin && (
            <>
              <h3 className="mt-6 border-t border-line pt-4 text-[17px] font-semibold">
                De dónde vino
              </h3>
              <dl className="mt-2 space-y-2">
                {[
                  ["Turnos", r.byType.turno],
                  ["Productos", r.byType.producto],
                  ["Abonos", r.byType.abono],
                ].map(([label, v]) => (
                  <div
                    key={label}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <dt className="text-ink2">{label}</dt>
                    <dd className="num font-semibold">{formatARS(v)}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>

        {/* Movimientos */}
        <div
          className={`card col-span-2 p-5 ${multiDay ? "" : "col-start-1 row-span-2 row-start-1"}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[22px]">Movimientos</h2>
            <div className="flex items-center gap-2">
              {s.isAdmin && (
                <div
                  className="flex rounded-full border border-line p-0.5"
                  role="group"
                  aria-label="Mostrar"
                >
                  {[
                    ["todo", "Todo"],
                    ["ingresos", "Ingresos"],
                    ["gastos", "Gastos"],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={filter === id}
                      onClick={() => setFilter(id)}
                      className={`min-h-8 rounded-full px-3 text-[14px] font-semibold transition-colors ${filter === id ? "bg-ink text-paper" : "text-ink2 hover:text-ink"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {s.isAdmin && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={download}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Descargar planilla
                </button>
              )}
            </div>
          </div>
          {moves.length ? (
            <div className="mt-3 max-h-[460px] overflow-y-auto">
              <table className="w-full text-left text-[15px]">
                <thead className="sticky top-0 bg-card text-[13px] text-ink3">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-semibold">Día</th>
                    <th className="py-2 pr-3 font-semibold">Qué</th>
                    <th className="py-2 pr-3 font-semibold">Tipo</th>
                    <th className="py-2 pr-3 font-semibold">Pago</th>
                    <th className="py-2 text-right font-semibold">Monto</th>
                    {s.isAdmin && (
                      <th className="w-10 py-2">
                        <span className="sr-only">Borrar</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {moves.map((m) => (
                    <tr key={`${m.tipo}-${m.id}`} className="hover:bg-paper">
                      <td className="whitespace-nowrap py-2.5 pr-3">
                        <span className="block font-semibold leading-tight">
                          {fmtShortDate(m.fecha)}
                        </span>
                        <span className="num block text-[13px] text-ink3">
                          {m.hora
                            ? `${m.hora} h`
                            : DAY_LONG[parseISO(m.fecha).getUTCDay()]}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="block font-semibold leading-tight">
                          {m.concepto}
                        </span>
                        {m.detalle && (
                          <span className="block text-[13px] text-ink3">
                            {m.detalle}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-ink2">
                        {TYPE_LABEL[m.tipo]}
                      </td>
                      <td className="py-2.5 pr-3 text-ink2">
                        {m.metodo
                          ? CASH_METHODS.find((x) => x.id === m.metodo)?.label ||
                            m.metodo
                          : ""}
                      </td>
                      <td
                        className={`num whitespace-nowrap py-2.5 text-right font-semibold ${m.signo < 0 ? "text-signal" : ""}`}
                      >
                        {m.signo < 0 ? "− " : ""}
                        {formatARS(m.monto)}
                      </td>
                      {s.isAdmin && (
                        <td className="py-1 text-right">
                          {m.g && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm !h-8 !min-h-8 !w-8 !p-0"
                              aria-label={`Borrar ${m.concepto}`}
                              onClick={() =>
                                s.act.deleteRow(
                                  "gastos",
                                  m.id,
                                  "Gasto borrado.",
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3 text-[15px] text-ink3">
              No hay movimientos en estas fechas.
            </p>
          )}
        </div>

        {/* Por barbero */}
        {s.isAdmin && (
          <div
            className={`card self-start p-5 ${multiDay ? "" : "col-start-3"}`}
          >
            <h2 className="text-[22px]">Por {s.words.pro}</h2>
            {r.byPro.length ? (
              <ul className="mt-2 divide-y divide-line">
                {r.byPro.map(({ p, n, total }) => (
                  <li key={p.id} className="flex items-center gap-3 py-3">
                    <Avatar pro={p} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">
                        {p.nombre}
                      </span>
                      <span className="block text-[14px] text-ink3">
                        {n} {n === 1 ? "turno" : "turnos"}
                      </span>
                    </span>
                    <span className="num text-[18px] font-semibold">
                      {formatARS(total)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[15px] text-ink3">
                Todavía nadie cobró en estas fechas.
              </p>
            )}
          </div>
        )}
      </div>
      {s.isAdmin && <YearChart entries={entries} />}
      <SaleSheet
        open={sheet === "venta"}
        products={sellable}
        onClose={() => onSheet(null)}
      />
      <ExpenseSheet open={sheet === "gasto"} onClose={() => onSheet(null)} />
    </section>
  );
}

function SaleSheet({ open, products, onClose }) {
  const s = useStaff();
  const [id, setId] = useState("");
  const [qty, setQty] = useState(1);
  const [metodo, setMetodo] = useState("efectivo");
  const [err, setErr] = useState("");
  if (!open) return null;
  const p = products.find((x) => x.id === id);
  const save = async () => {
    if (!p) return setErr("Elegí un producto.");
    const r = await s.act.sellProduct({
      producto_id: p.id,
      cantidad: qty,
      metodo,
    });
    if (r.ok) {
      setId("");
      setQty(1);
      setErr("");
      onClose();
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Vender producto"
      footer={
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={save}
          disabled={!p}
        >
          {p ? `Cobrado ${formatARS(p.precio * qty)}` : "Elegí un producto"}
        </button>
      }
    >
      <div className="space-y-5">
        <ul className="space-y-2">
          {products.map((x) => (
            <li key={x.id}>
              <button
                type="button"
                disabled={Number(x.stock) <= 0}
                aria-pressed={id === x.id}
                onClick={() => {
                  setId(x.id);
                  setQty(1);
                }}
                className={`flex w-full items-center gap-3 rounded-card border p-3 text-left transition-colors disabled:opacity-45 ${id === x.id ? "border-brand bg-brandSoft" : "border-line bg-card hover:border-ink3"}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{x.nombre}</span>
                  <span className="block text-[14px] text-ink3">
                    {Number(x.stock) > 0 ? `Quedan ${x.stock}` : "Sin stock"}
                  </span>
                </span>
                <span className="num text-[19px] font-semibold">
                  {formatARS(x.precio)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {p && (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold">Cantidad</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !w-10 !p-0"
                  aria-label="Uno menos"
                  onClick={() => setQty(Math.max(1, qty - 1))}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="num w-8 text-center text-[22px] font-bold">
                  {qty}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !w-10 !p-0"
                  aria-label="Uno más"
                  onClick={() => setQty(Math.min(Number(p.stock), qty + 1))}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div>
              <p className="label">Cómo pagó</p>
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
            </div>
          </>
        )}
        <ErrorNote>{err}</ErrorNote>
      </div>
    </Sheet>
  );
}

const EXPENSE_HINTS = [
  "Alquiler",
  "Luz",
  "Agua",
  "Internet",
  "Productos",
  "Sueldos",
  "Limpieza",
];

function ExpenseSheet({ open, onClose }) {
  const s = useStaff();
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(s.today);
  const [err, setErr] = useState("");
  if (!open) return null;
  const save = async () => {
    const name = cleanText(concepto, 60);
    const value = Math.round(Number(monto) || 0);
    if (name.length < 2) return setErr("Poné qué pagaste.");
    if (value <= 0 || value > 100000000) return setErr("Poné el monto.");
    const r = await s.act.saveRow(
      "gastos",
      { concepto: name, monto: value, fecha: fecha || s.today },
      "Gasto cargado.",
    );
    if (r.ok) {
      setConcepto("");
      setMonto("");
      setErr("");
      onClose();
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Cargar gasto"
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Guardar gasto
        </button>
      }
    >
      <div className="space-y-5">
        <div>
          <label className="label" htmlFor="gs-c">
            Qué pagaste
          </label>
          <input
            id="gs-c"
            data-autofocus
            className="field"
            maxLength={60}
            placeholder="Alquiler"
            value={concepto}
            onChange={(e) => setConcepto(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXPENSE_HINTS.map((h) => (
              <button
                key={h}
                type="button"
                className="chip !min-h-9 !px-3"
                aria-pressed={concepto === h}
                onClick={() => setConcepto(h)}
              >
                {h}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="gs-m">
              Monto
            </label>
            <input
              id="gs-m"
              className="field num !text-[22px]"
              inputMode="numeric"
              placeholder="0"
              value={monto}
              onChange={(e) =>
                setMonto(e.target.value.replace(/\D/g, "").slice(0, 9))
              }
            />
          </div>
          <div>
            <label className="label" htmlFor="gs-f">
              Día
            </label>
            <input
              id="gs-f"
              type="date"
              max={s.today}
              className="field"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>
        </div>
        <ErrorNote>{err}</ErrorNote>
      </div>
    </Sheet>
  );
}

function Mini({ label, value, warn }) {
  return (
    <div className="card px-3 py-3">
      <dt className="text-[13px] leading-tight text-ink3">{label}</dt>
      <dd
        className={`num mt-1 text-[19px] font-bold leading-tight ${warn ? "text-signal" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

const MONTH_NAMES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];
const YEAR_KINDS = [
  ["total", "Recaudación total"],
  ["barberia", "Barbería"],
  ["productos", "Productos"],
];

/** Lo recaudado en cada mes del año. Barbería = turnos y abonos; Productos = ventas. */
function YearChart({ entries }) {
  const s = useStaff();
  const thisYear = Number(s.today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [kind, setKind] = useState("total");
  const [hover, setHover] = useState(null);
  const months = useMemo(() => {
    const out = Array(12).fill(0);
    entries.forEach((e) => {
      if (Number(e.fecha.slice(0, 4)) !== year) return;
      if (kind === "barberia" && e.tipo === "producto") return;
      if (kind === "productos" && e.tipo !== "producto") return;
      out[Number(e.fecha.slice(5, 7)) - 1] += e.monto;
    });
    return out;
  }, [entries, year, kind]);
  const max = Math.max(1, ...months);
  const total = months.reduce((t, m) => t + m, 0);
  const nowMonth = year === thisYear ? Number(s.today.slice(5, 7)) - 1 : 12;

  return (
    <div className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-[22px]">Mes a mes</h2>
        <div
          className="-mx-1 flex gap-1 overflow-x-auto px-1 rounded-full border border-line bg-card p-1"
          role="group"
          aria-label="Qué mostrar"
        >
          {YEAR_KINDS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={kind === id}
              onClick={() => setKind(id)}
              className={`min-h-9 shrink-0 rounded-full px-3 text-[14px] font-semibold transition-colors sm:px-4 sm:text-[15px] ${kind === id ? "bg-ink text-paper" : "text-ink2 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn btn-ghost btn-sm !w-9 !p-0"
            aria-label="Año anterior"
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="num w-14 text-center text-[17px] font-semibold">
            {year}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm !w-9 !p-0"
            aria-label="Año siguiente"
            disabled={year >= thisYear}
            onClick={() => setYear(year + 1)}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="mt-2 text-[15px] text-ink2">
        En {year}: <b className="num text-ink">{formatARS(total)}</b>
      </p>

      <div
        className="mt-8 flex h-60 items-end gap-1.5 border-b border-line sm:gap-3"
        role="list"
        aria-label={`Recaudado por mes en ${year}`}
        onMouseLeave={() => setHover(null)}
      >
        {months.map((m, i) => {
          const on = hover === i;
          const future = i > nowMonth;
          return (
            <button
              key={i}
              type="button"
              role="listitem"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onClick={() => setHover(on ? null : i)}
              aria-label={`${MONTH_NAMES[i]} ${year}: ${formatARS(m)}`}
              className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            >
              {on && (
                <span
                  className="num pointer-events-none absolute z-10 whitespace-nowrap rounded-ctl bg-ink px-2.5 py-1 text-[13px] font-semibold text-paper shadow"
                  style={{
                    bottom: `calc(${Math.max(1, (m / max) * 100)}% + 8px)`,
                  }}
                >
                  {formatARS(m)}
                </span>
              )}
              <span
                className={`block w-full max-w-[56px] rounded-t-[4px] transition-colors ${future ? "bg-line" : on ? "bg-ink" : "bg-brand"}`}
                style={{ height: `${m ? Math.max(1.5, (m / max) * 100) : 1}%` }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-3" aria-hidden="true">
        {MONTH_NAMES.map((n, i) => (
          <span
            key={n}
            className={`min-w-0 flex-1 text-center text-[12px] sm:text-[13px] ${hover === i ? "font-semibold text-ink" : "text-ink3"}`}
          >
            {n}
          </span>
        ))}
      </div>
    </div>
  );
}
