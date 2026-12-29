// Agenda de computadora y tablet: calendario de día, semana y mes, como una agenda de pared.
// Una sola columna por día: cada turno dice cliente, servicio y barbero, con el color del barbero.
// Libre = verde claro (se toca para dar un turno). Fuera de horario = gris rayado.
import { useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
} from "lucide-react";
import { isActive, windowsFor } from "../../lib/booking.js";
import {
  addDaysISO,
  DAY_LONG,
  DAY_SHORT,
  fmtDayLong,
  nowMinutes,
  parseISO,
  toHHMM,
  toMin,
  weekday,
} from "../../lib/time.js";
import { Avatar } from "../ui.jsx";
import { useStaff } from "./context.js";
import { BlockSheet, BookingSheet } from "./sheets.jsx";

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const PPM = 2; // píxeles por minuto: una hora mide 120 px
const CARD_MIN = 30; // todas las tarjetas de turno miden lo mismo: media hora
const CARD_H = CARD_MIN * PPM - 4;
const VIEWS = [
  ["dia", "Día"],
  ["semana", "Semana"],
  ["mes", "Mes"],
];

const tint = (pro, a) => `rgb(var(--pro-${pro?.color || "pine"}) / ${a})`;
const mondayOf = (iso) => addDaysISO(iso, -((weekday(iso) + 6) % 7));
const monthStart = (iso) => `${iso.slice(0, 7)}-01`;
const addMonths = (iso, n) => {
  const d = parseISO(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
const first = (name) => String(name || "").split(" ")[0];

// Recuerda vista, fecha y barbero elegido si el calendario se vuelve a montar (por ejemplo, al girar la tablet).
const memo = { view: "dia", date: null, proId: null };

export default function CalendarBoard() {
  const s = useStaff();
  const { isAdmin, user, today } = s;
  const pros = s.barbers.filter((b) => b.activo);
  const [view, setViewRaw] = useState(memo.view);
  const [date, setDateRaw] = useState(memo.date || today);
  const setView = (v) => setViewRaw((memo.view = v));
  const setDate = (d) =>
    setDateRaw((prev) => (memo.date = typeof d === "function" ? d(prev) : d));
  const [proId, setProIdRaw] = useState(
    isAdmin ? memo.proId || "todos" : user.barbero_id || "todos",
  );
  const setProId = (id) => setProIdRaw((memo.proId = id));
  const [openId, setOpenId] = useState(null);
  const dateInput = useRef(null);
  const [blockFor, setBlockFor] = useState(null);

  const shownPros =
    proId === "todos" ? pros : pros.filter((p) => p.id === proId);
  const mine = (b) => proId === "todos" || b.barbero_id === proId;
  const closedDays = useMemo(
    () =>
      new Set(
        s.blocks
          .filter((k) => !k.barbero_id && !k.hora_inicio)
          .map((k) => k.fecha),
      ),
    [s.blocks],
  );

  // Rango horario de la grilla: desde el que abre más temprano hasta el que cierra más tarde
  const [startMin, endMin] = useMemo(() => {
    let a = 24 * 60;
    let z = 0;
    pros.forEach((p) =>
      [0, 1, 2, 3, 4, 5, 6].forEach((d) => {
        const day = p.horarios?.[d];
        if (!day?.activo) return;
        [day.manana, day.tarde].forEach((w) => {
          if (Array.isArray(w) && w[0] < w[1]) {
            a = Math.min(a, toMin(w[0]));
            z = Math.max(z, toMin(w[1]));
          }
        });
      }),
    );
    if (a >= z) return [9 * 60, 21 * 60];
    return [Math.floor(a / 60) * 60, Math.ceil(z / 60) * 60];
  }, [pros]);

  const step = (n) => {
    if (view === "dia") setDate((d) => addDaysISO(d, n));
    else if (view === "semana") setDate((d) => addDaysISO(d, 7 * n));
    else setDate((d) => addMonths(d, n));
  };

  const title = useMemo(() => {
    const d = parseISO(date);
    if (view === "dia")
      return date === today
        ? `Hoy, ${fmtDayLong(date).toLowerCase()}`
        : fmtDayLong(date);
    if (view === "semana") {
      const a = mondayOf(date);
      const z = addDaysISO(a, 6);
      const da = parseISO(a);
      const dz = parseISO(z);
      return da.getUTCMonth() === dz.getUTCMonth()
        ? `${da.getUTCDate()} al ${dz.getUTCDate()} de ${MONTHS[dz.getUTCMonth()]}`
        : `${da.getUTCDate()} de ${MONTHS[da.getUTCMonth()]} al ${dz.getUTCDate()} de ${MONTHS[dz.getUTCMonth()]}`;
    }
    return `${MONTHS[d.getUTCMonth()][0].toUpperCase()}${MONTHS[d.getUTCMonth()].slice(1)} ${d.getUTCFullYear()}`;
  }, [date, view, today]);

  // Números del período visible
  const range = useMemo(() => {
    if (view === "dia") return [date, date];
    if (view === "semana")
      return [mondayOf(date), addDaysISO(mondayOf(date), 6)];
    const a = monthStart(date);
    return [a, addDaysISO(addMonths(a, 1), -1)];
  }, [date, view]);
  const stats = useMemo(() => {
    const list = s.bookings.filter(
      (b) => b.fecha >= range[0] && b.fecha <= range[1] && mine(b),
    );
    const live = list.filter(isActive);
    const done = list.filter((b) => b.estado === "completado");
    const busyMin = live.reduce(
      (t, b) => t + (toMin(b.hora_fin) - toMin(b.hora_inicio)),
      0,
    );
    let openMin = 0;
    for (let iso = range[0]; iso <= range[1]; iso = addDaysISO(iso, 1)) {
      if (closedDays.has(iso)) continue;
      shownPros.forEach((p) =>
        windowsFor(p, iso).forEach(([a, z]) => (openMin += z - a)),
      );
    }
    return {
      turnos: live.length,
      atendidos: done.length,
      libres: Math.max(0, openMin - busyMin),
      ocupacion: openMin ? Math.round((busyMin / openMin) * 100) : 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.bookings, range, proId, shownPros, closedDays]);

  const openSlot = (fecha, barbero_id, min) =>
    s.openNew({ fecha, barbero_id, hora: toHHMM(min) });
  const booking = openId && s.bookings.find((b) => b.id === openId);

  return (
    <section aria-labelledby="cal-h" className="space-y-5">
      {/* Barra de arriba */}
      <div className="flex flex-wrap items-center gap-3">
        <h1
          id="cal-h"
          className="mr-auto text-[34px] leading-none first-letter:uppercase"
        >
          {title}
        </h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setDate(today)}
          >
            Hoy
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm !w-10 !p-0"
            aria-label="Anterior"
            onClick={() => step(-1)}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm !w-10 !p-0"
            aria-label="Siguiente"
            onClick={() => step(1)}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="relative">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const el = dateInput.current;
                if (!el) return;
                // Abre el calendario del navegador; si no se puede, al menos enfoca el campo
                try {
                  el.showPicker();
                } catch {
                  el.focus();
                  el.click();
                }
              }}
            >
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              Ir a fecha
            </button>
            <input
              ref={dateInput}
              type="date"
              tabIndex={-1}
              aria-label="Ir a una fecha"
              className="pointer-events-none absolute bottom-0 left-0 h-0 w-full opacity-0"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </span>
        </div>
        <div
          className="flex rounded-full border border-line bg-card p-1"
          role="group"
          aria-label="Vista"
        >
          {VIEWS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={`min-h-9 rounded-full px-4 text-[15px] font-semibold transition-colors ${view === id ? "bg-ink text-paper" : "text-ink2 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() =>
            s.openNew({
              fecha: date,
              barbero_id: proId === "todos" ? undefined : proId,
            })
          }
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nuevo turno
        </button>
      </div>

      {/* Filtro por barbero y números del período */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {isAdmin && pros.length > 1 && (
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={`Filtrar por ${s.words.pro}`}
          >
            <button
              type="button"
              className="chip"
              aria-pressed={proId === "todos"}
              onClick={() => setProId("todos")}
            >
              Todos
            </button>
            {pros.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`chip !pl-1.5 ${proId !== "todos" && proId !== b.id ? "opacity-50" : ""}`}
                aria-pressed={proId === b.id}
                onClick={() => setProId(b.id)}
                style={
                  proId === b.id
                    ? {
                        background: tint(b, 1),
                        borderColor: tint(b, 1),
                        color: "rgb(var(--paper))",
                      }
                    : undefined
                }
              >
                <Avatar pro={b} size={26} />
                {first(b.nombre)}
                {proId !== b.id && (
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: tint(b, 1) }}
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </div>
        )}
        <dl className="ml-auto flex flex-wrap gap-x-6 gap-y-1 text-[14px]">
          <Stat label="Turnos" value={stats.turnos} />
          <Stat label="Atendidos" value={stats.atendidos} />
          <Stat label="Ocupación" value={`${stats.ocupacion} %`} />
        </dl>
      </div>

      <Legend />

      {view === "mes" ? (
        <MonthGrid
          date={date}
          today={today}
          pros={shownPros}
          mine={mine}
          closedDays={closedDays}
          onPick={(iso) => {
            setDate(iso);
            setView("dia");
          }}
        />
      ) : (
        <div>
          <TimeGrid
            startMin={startMin}
            endMin={endMin}
            today={today}
            columns={
              view === "dia"
                ? [
                    {
                      key: date,
                      date,
                      pro: proId === "todos" ? null : shownPros[0],
                      label: date,
                      closed: closedDays.has(date),
                    },
                  ]
                : Array.from({ length: 7 }, (_, i) => {
                    const iso = addDaysISO(mondayOf(date), i);
                    return {
                      key: iso,
                      date: iso,
                      pro: proId === "todos" ? null : shownPros[0],
                      label: iso,
                      closed: closedDays.has(iso),
                    };
                  })
            }
            pros={shownPros}
            mine={mine}
            dayHeader={view === "semana"}
            single={view === "dia"}
            onOpen={(b) => setOpenId(b.id)}
            onSlot={openSlot}
            onBlock={(pro, iso) => setBlockFor({ pro, date: iso })}
            onDayClick={(iso) => {
              setDate(iso);
              setView("dia");
            }}
          />
        </div>
      )}

      <BookingSheet booking={booking} onClose={() => setOpenId(null)} />
      <BlockSheet
        open={Boolean(blockFor)}
        pro={blockFor?.pro}
        date={blockFor?.date}
        onClose={() => setBlockFor(null)}
      />
    </section>
  );
}

function Stat({ label, value }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-ink3">{label}</dt>
      <dd className="num text-[17px] font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Legend() {
  const s = useStaff();
  return (
    <ul
      className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink2"
      aria-label="Referencias"
    >
      <li className="flex items-center gap-2">
        <span
          className="cal-free h-3 w-5 rounded-[3px] border border-free/30"
          aria-hidden="true"
        />
        Libre, tocá para dar un turno
      </li>
      <li className="flex items-center gap-2">
        <span
          className="h-3 w-5 rounded-[3px] border-l-[3px] border-plum bg-plum/30"
          aria-hidden="true"
        />
        Ocupado, con el color de cada {s.words.pro}
      </li>
      {s.isAdmin && <li>Arrastrá un turno para cambiarle el horario</li>}
      <li className="flex items-center gap-2">
        <span className="cal-off h-3 w-5 rounded-[3px]" aria-hidden="true" />
        No atiende o bloqueado
      </li>
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Grilla horaria (día y semana)                                       */
/* ------------------------------------------------------------------ */
function TimeGrid({
  startMin,
  endMin,
  today,
  columns,
  pros,
  mine,
  dayHeader,
  single,
  onOpen,
  onSlot,
  onBlock,
  onDayClick,
}) {
  const s = useStaff();
  const [hover, setHover] = useState(null); // { key, min }
  const height = (endMin - startMin) * PPM;
  const hours = [];
  for (let m = startMin; m <= endMin; m += 60) hours.push(m);
  const nowMin = nowMinutes(s.now);
  const interval = Number(s.config.intervalo_minutos) || 30;

  // El botón "libre" arranca en la hora `from` (no al principio de la grilla)
  const snap = (e, from) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = from + (e.clientY - rect.top) / PPM;
    return Math.floor(raw / interval) * interval;
  };

  // Arrastrar un turno (solo el dueño, turnos que todavía no se cerraron) a otra hora o día.
  const [drag, setDrag] = useState(null); // { id, date, min }
  const dragRef = useRef(null);
  const justDragged = useRef(false);
  const canDrag = (b) =>
    s.isAdmin && ["confirmado", "en_silla"].includes(b.estado);
  const dragTarget = (e) => {
    const d = dragRef.current;
    const cols = [...document.querySelectorAll("[data-cal-col]")];
    const col =
      cols.find((el) => {
        const r = el.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX < r.right;
      }) || cols.find((el) => el.dataset.calCol === d.b.fecha);
    if (!col) return null;
    const r = col.getBoundingClientRect();
    const dur =
      Number(d.b.duracion_min) || toMin(d.b.hora_fin) - toMin(d.b.hora_inicio);
    const raw = startMin + (e.clientY - r.top - d.grab) / PPM;
    const min = Math.max(
      startMin,
      Math.min(endMin - dur, Math.round(raw / interval) * interval),
    );
    return { id: d.b.id, date: col.dataset.calCol, min, pro: d.pro };
  };
  const dragHandlers = (b, pro) =>
    canDrag(b)
      ? {
          onPointerDown: (e) => {
            if (e.button !== 0) return;
            const r = e.currentTarget.getBoundingClientRect();
            dragRef.current = {
              b,
              pro,
              x: e.clientX,
              y: e.clientY,
              grab: e.clientY - r.top,
              on: false,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          },
          onPointerMove: (e) => {
            const d = dragRef.current;
            if (!d) return;
            if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6)
              return;
            d.on = true;
            setDrag(dragTarget(e));
          },
          onPointerUp: async (e) => {
            const d = dragRef.current;
            if (!d?.on) {
              dragRef.current = null;
              return;
            }
            const t = dragTarget(e);
            dragRef.current = null;
            justDragged.current = true;
            setTimeout(() => (justDragged.current = false), 0);
            setDrag(null);
            if (!t) return;
            const hora = toHHMM(t.min);
            if (t.date === b.fecha && hora === b.hora_inicio) return;
            await s.act.moveBooking(b, t.date, hora);
          },
          onPointerCancel: () => {
            dragRef.current = null;
            setDrag(null);
          },
        }
      : {};

  return (
    <div className="card overflow-hidden">
      {/* Encabezados de columna */}
      <div className="sticky top-0 z-20 flex border-b border-line bg-card">
        <div className="w-14 shrink-0" />
        {columns.map((c) => {
          const d = parseISO(c.date);
          const isToday = c.date === today;
          return (
            <div
              key={c.key}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 border-l border-line px-3 py-2.5"
            >
              {single ? (
                <span className="text-[14px] text-ink3">
                  {c.pro
                    ? `Turnos de ${c.pro.nombre}`
                    : `Todos los ${s.words.Pros.toLowerCase()}`}
                </span>
              ) : dayHeader ? (
                <button
                  type="button"
                  onClick={() => onDayClick(c.date)}
                  className="flex items-baseline gap-2 text-left hover:underline"
                >
                  <span
                    className={`text-[14px] ${isToday ? "font-semibold text-brand" : "text-ink3"}`}
                  >
                    {DAY_SHORT[d.getUTCDay()]}
                  </span>
                  <span
                    className={`num text-[22px] font-bold leading-none ${isToday ? "text-brand" : ""}`}
                  >
                    {d.getUTCDate()}
                  </span>
                </button>
              ) : (
                <span className="flex min-w-0 items-center gap-2">
                  <Avatar pro={c.pro} size={30} />
                  <span className="truncate font-semibold">
                    {c.pro?.nombre}
                  </span>
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: tint(c.pro, 1) }}
                    aria-hidden="true"
                  />
                </span>
              )}
              {c.pro && !c.closed && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm !h-8 !min-h-8 !w-8 !p-0"
                  aria-label={`Bloquear un horario de ${first(c.pro.nombre)}`}
                  title="Bloquear un horario"
                  onClick={() => onBlock(c.pro, c.date)}
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex">
        {/* Horas */}
        <div
          className="relative w-14 shrink-0"
          style={{ height }}
          aria-hidden="true"
        >
          {hours.map((m) => (
            <span
              key={m}
              className={`num absolute right-2 text-[12px] text-ink3 ${m === startMin ? "" : "-translate-y-1/2"}`}
              style={{ top: (m - startMin) * PPM + (m === startMin ? 2 : 0) }}
            >
              {m < endMin ? toHHMM(m) : ""}
            </span>
          ))}
        </div>

        {columns.map((c) => {
          const colPros = c.pro ? [c.pro] : pros;
          const windows = c.closed
            ? []
            : mergeWindows(colPros.flatMap((p) => windowsFor(p, c.date)));
          const bookings = s.bookings
            .filter(
              (b) =>
                b.fecha === c.date &&
                b.estado !== "cancelado" &&
                (c.pro ? b.barbero_id === c.pro.id : mine(b)),
            )
            .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
          // Todas las tarjetas miden lo mismo y, si coinciden, van una debajo de la otra.
          const pos = stackDown(bookings, startMin);
          const blocks = s.blocks.filter(
            (k) =>
              k.fecha === c.date &&
              k.hora_inicio &&
              (!k.barbero_id || colPros.some((p) => p.id === k.barbero_id)),
          );
          const slotPro = c.pro || (pros.length === 1 ? pros[0] : null);
          const isToday = c.date === today;
          return (
            <div
              key={c.key}
              data-cal-col={c.date}
              className="cal-col relative min-w-0 flex-1 border-l border-line"
              style={{ height, "--hour": `${60 * PPM}px` }}
            >
              {/* Fondo: fuera de horario rayado, libre en verde */}
              <div className="cal-off absolute inset-0" aria-hidden="true" />
              {windows.map(([a, z]) => (
                <button
                  key={a}
                  type="button"
                  className="cal-free absolute inset-x-0"
                  style={{ top: (a - startMin) * PPM, height: (z - a) * PPM }}
                  aria-label={`Libre de ${toHHMM(a)} a ${toHHMM(z)}${slotPro ? `, ${first(slotPro.nombre)}` : ""}. Dar un turno`}
                  onMouseMove={(e) =>
                    setHover({
                      key: c.key,
                      min: Math.max(a, Math.min(z - interval, snap(e, a))),
                    })
                  }
                  onMouseLeave={() => setHover(null)}
                  onClick={(e) =>
                    onSlot(
                      c.date,
                      slotPro?.id,
                      Math.max(a, Math.min(z - interval, snap(e, a))),
                    )
                  }
                />
              ))}
              {c.closed && (
                <p className="absolute inset-x-0 top-6 text-center text-[14px] font-semibold text-ink3">
                  Cerrado
                </p>
              )}
              {/* Líneas de cada hora */}
              <div
                className="cal-lines pointer-events-none absolute inset-0"
                aria-hidden="true"
              />

              {hover?.key === c.key && (
                <div
                  className="pointer-events-none absolute inset-x-1 z-[1] flex items-center gap-1 rounded-[6px] border border-dashed border-free/60 px-2 text-[12px] font-semibold text-free"
                  style={{
                    top: (hover.min - startMin) * PPM,
                    height: interval * PPM,
                  }}
                  aria-hidden="true"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {toHHMM(hover.min)}
                </div>
              )}

              {blocks.map((k) => (
                <div
                  key={k.id}
                  className="cal-block absolute inset-x-1 z-[2] flex items-start gap-1.5 overflow-hidden rounded-[6px] px-2 py-1 text-[12px] text-ink2"
                  style={{
                    top: (toMin(k.hora_inicio) - startMin) * PPM,
                    height: Math.max(
                      18,
                      (toMin(k.hora_fin) - toMin(k.hora_inicio)) * PPM,
                    ),
                  }}
                >
                  <Lock
                    className="mt-0.5 h-3 w-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{k.motivo || "Bloqueado"}</span>
                  {(s.isAdmin || k.barbero_id) && (
                    <button
                      type="button"
                      className="ml-auto shrink-0 font-semibold underline"
                      onClick={() => s.act.deleteBlock(k.id)}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              ))}

              {bookings.map((b) => {
                return (
                  <Event
                    key={b.id}
                    b={b}
                    lane={{ i: 0, of: 1 }}
                    top={
                      pos
                        ? pos.get(b.id)
                        : (toMin(b.hora_inicio) - startMin) * PPM
                    }
                    pro={s.pro(b.barbero_id)}
                    onOpen={() => !justDragged.current && onOpen(b)}
                    dragging={drag?.id === b.id}
                    draggable={canDrag(b)}
                    {...dragHandlers(b, s.pro(b.barbero_id))}
                  />
                );
              })}

              {drag?.date === c.date && (
                <div
                  className="pointer-events-none absolute inset-x-1 z-[4] flex items-center gap-2 rounded-[8px] border-2 border-dashed px-2.5 text-[14px] font-semibold text-ink shadow-[0_6px_16px_rgb(0_0_0/0.18)]"
                  style={{
                    top: (drag.min - startMin) * PPM,
                    height: CARD_H,
                    borderColor: tint(drag.pro, 1),
                    background: `linear-gradient(${tint(drag.pro, 0.4)}, ${tint(drag.pro, 0.4)}), rgb(var(--card))`,
                  }}
                  aria-hidden="true"
                >
                  <span className="num">{toHHMM(drag.min)}</span>
                  <span className="truncate text-ink2">
                    {s.bookings.find((x) => x.id === drag.id)?.cliente_nombre}
                  </span>
                </div>
              )}

              {isToday && nowMin >= startMin && nowMin <= endMin && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-[3] flex items-center"
                  style={{ top: (nowMin - startMin) * PPM }}
                  aria-label={`Ahora, ${toHHMM(nowMin)}`}
                >
                  <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-signal" />
                  <span className="h-0.5 flex-1 bg-signal" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Event({ b, lane, top, pro, onOpen, dragging, draggable, ...drag }) {
  const h = CARD_H;
  const w = 100 / lane.of;
  const done = b.estado === "completado";
  const noShow = b.estado === "no_asistio";
  const chair = b.estado === "en_silla";
  return (
    <button
      type="button"
      onClick={onOpen}
      {...drag}
      title={draggable ? "Arrastralo para cambiarle el horario" : undefined}
      className={`absolute z-[2] overflow-hidden rounded-[8px] border-l-4 px-2.5 py-1 text-left leading-tight shadow-[0_1px_2px_rgb(0_0_0/0.08)] transition-[filter,opacity] hover:brightness-95 ${
        chair ? "ring-2 ring-brand" : ""
      } ${done || noShow ? "opacity-80" : ""} ${draggable ? "cursor-grab touch-none select-none active:cursor-grabbing" : ""} ${dragging ? "opacity-40" : ""}`}
      style={{
        top,
        height: h,
        left: `calc(${lane.i * w}% + 4px)`,
        width: `calc(${w}% - 8px)`,
        background: `linear-gradient(${tint(pro, 0.3)}, ${tint(pro, 0.3)}), rgb(var(--card))`,
        borderLeftColor: tint(pro, 1),
      }}
      aria-label={`${b.hora_inicio} a ${b.hora_fin}, ${b.cliente_nombre}, ${b.servicio_nombre}${pro ? `, con ${first(pro.nombre)}` : ""}`}
    >
      <span
        className={`flex items-baseline gap-1.5 text-[14px] font-semibold text-ink ${noShow ? "line-through" : ""}`}
      >
        <span className="num shrink-0 text-[13px]">{b.hora_inicio}</span>
        <span className="truncate">{b.cliente_nombre}</span>
        {done && (
          <Check
            className="h-3.5 w-3.5 shrink-0 self-center text-brand"
            aria-hidden="true"
          />
        )}
      </span>
      {h > 36 && (
        <span className="block truncate text-[13px] text-ink2">
          {b.servicio_nombre}
        </span>
      )}
      {h > 52 && pro && (
        <span
          className="block truncate text-[12px] font-semibold"
          style={{ color: tint(pro, 1) }}
        >
          {pro.nombre}
        </span>
      )}
    </button>
  );
}

/** Une ventanas que se pisan (varios barberos) para pintar el "libre". */
function mergeWindows(list) {
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  const out = [];
  sorted.forEach(([a, z]) => {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], z);
    else out.push([a, z]);
  });
  return out;
}

/** Día: cada tarjeta va a su hora; si la anterior todavía ocupa ese lugar, se pone justo debajo. */
function stackDown(bookings, startMin) {
  const out = new Map();
  let bottom = -Infinity;
  bookings.forEach((b) => {
    const top = Math.max((toMin(b.hora_inicio) - startMin) * PPM, bottom + 4);
    out.set(b.id, top);
    bottom = top + CARD_H;
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Mes                                                                 */
/* ------------------------------------------------------------------ */
function MonthGrid({ date, today, pros, mine, closedDays, onPick }) {
  const s = useStaff();
  const start = mondayOf(monthStart(date));
  const month = date.slice(0, 7);
  const days = Array.from({ length: 42 }, (_, i) => addDaysISO(start, i));
  const weeks = days[35].slice(0, 7) === month ? 6 : 5;
  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-line bg-card">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <p key={d} className="px-3 py-2 text-[13px] font-semibold text-ink3">
            {DAY_LONG[d]}
          </p>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.slice(0, weeks * 7).map((iso) => {
          const d = parseISO(iso);
          const out = iso.slice(0, 7) !== month;
          const list = s.bookings
            .filter((b) => b.fecha === iso && isActive(b) && mine(b))
            .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
          const closed = closedDays.has(iso);
          const open = closed
            ? 0
            : pros.reduce(
                (t, p) =>
                  t + windowsFor(p, iso).reduce((x, [a, z]) => x + z - a, 0),
                0,
              );
          const used = list.reduce(
            (t, b) => t + toMin(b.hora_fin) - toMin(b.hora_inicio),
            0,
          );
          const pct = open ? Math.min(100, Math.round((used / open) * 100)) : 0;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => onPick(iso)}
              className={`flex min-h-[124px] flex-col gap-1 border-b border-r border-line p-2 text-left transition-colors hover:bg-paper ${out ? "bg-sunk/40 text-ink3" : ""}`}
              aria-label={`${fmtDayLong(iso)}: ${closed ? "cerrado" : `${list.length} turnos`}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span
                  className={`num flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-[15px] font-bold ${iso === today ? "bg-ink text-paper" : ""}`}
                >
                  {d.getUTCDate()}
                </span>
                {closed ? (
                  <span className="text-[12px] font-semibold text-ink3">
                    Cerrado
                  </span>
                ) : open ? (
                  <span className="text-[12px] text-ink3">
                    {list.length
                      ? `${list.length} ${list.length === 1 ? "turno" : "turnos"}`
                      : "Libre"}
                  </span>
                ) : (
                  <span className="text-[12px] text-ink3">No se atiende</span>
                )}
              </span>
              {open > 0 && (
                <span
                  className="h-1.5 overflow-hidden rounded-full bg-free/20"
                  aria-hidden="true"
                  title={`${pct} % ocupado`}
                >
                  <span
                    className="block h-full origin-left rounded-full bg-brand"
                    style={{ transform: `scaleX(${pct / 100})` }}
                  />
                </span>
              )}
              <span className="mt-0.5 space-y-0.5">
                {list.slice(0, 3).map((b) => {
                  const pro = s.pro(b.barbero_id);
                  return (
                    <span
                      key={b.id}
                      className="flex items-center gap-1.5 truncate rounded-[4px] border-l-[3px] px-1.5 py-0.5 text-[12px] text-ink"
                      style={{
                        background: tint(pro, 0.32),
                        borderLeftColor: tint(pro, 1),
                      }}
                    >
                      <span className="num font-semibold">{b.hora_inicio}</span>
                      <span className="truncate">
                        {first(b.cliente_nombre)}
                      </span>
                    </span>
                  );
                })}
                {list.length > 3 && (
                  <span className="block px-1.5 text-[12px] font-semibold text-ink2">
                    y {list.length - 3} más
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
