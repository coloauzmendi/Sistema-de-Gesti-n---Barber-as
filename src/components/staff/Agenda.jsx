import { useMemo, useState } from "react";
import { Cake, CalendarDays, Lock, Plus } from "lucide-react";
import { gapsFor, isActive } from "../../lib/booking.js";
import { messages, waLink } from "../../lib/links.js";
import {
  addDaysISO,
  DAY_LONG,
  DAY_SHORT,
  fmtDayLong,
  fmtDuration,
  nowMinutes,
  parseISO,
  toHHMM,
} from "../../lib/time.js";
import { Avatar, StatusPill, WhatsAppIcon } from "../ui.jsx";
import { useStaff, useWide } from "./context.js";
import CalendarBoard from "./Calendar.jsx";
import { BlockSheet, BookingSheet, FillGapSheet } from "./sheets.jsx";

/** "Turnos de hoy", "Turnos de mañana", "Turnos del jueves 2" */
export function dayTitle(date, today) {
  if (date === today) return "Turnos de hoy";
  if (date === addDaysISO(today, 1)) return "Turnos de mañana";
  if (date === addDaysISO(today, -1)) return "Turnos de ayer";
  const d = parseISO(date);
  return `Turnos del ${DAY_LONG[d.getUTCDay()].toLowerCase()} ${d.getUTCDate()}`;
}

export default function Agenda() {
  // En la computadora: calendario de día, semana y mes. En el celular: la lista del día.
  const wide = useWide();
  return (
    <>
      <Birthdays />
      {wide ? <CalendarBoard /> : <DayList />}
    </>
  );
}

/** Aviso de los clientes que cumplen años hoy, con el saludo listo para mandar. */
function Birthdays() {
  const s = useStaff();
  const hoy = s.today.slice(5);
  const list = Object.entries(s.fichas || {})
    .filter(([, f]) => f?.cumple === hoy)
    .map(
      ([tel]) =>
        s.clients.find((c) => c.telefono === tel) || {
          telefono: tel,
          nombre: "Un cliente",
        },
    );
  if (!list.length) return null;
  const link = `${window.location.origin}/`;
  return (
    <div className="mb-5 space-y-2" role="status">
      {list.map((c) => {
        const wa = waLink(c.telefono, messages.birthday(c, s.config, link));
        return (
          <div
            key={c.telefono}
            className="flex items-center gap-3 rounded-card border border-free/30 bg-free/10 p-4"
          >
            <Cake className="h-6 w-6 shrink-0 text-brand" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-[16px]">
              Hoy cumple <b>{c.nombre}</b>.
            </p>
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
              >
                <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
                Escribir
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DayList() {
  const s = useStaff();
  const { user, isAdmin, barbers, today } = s;
  const activePros = barbers.filter((b) => b.activo);
  const [proId, setProId] = useState(
    isAdmin ? "todos" : user.barbero_id || "todos",
  );
  const [date, setDate] = useState(today);
  const [openBooking, setOpenBooking] = useState(null);
  const [gap, setGap] = useState(null);
  const [blockOpen, setBlockOpen] = useState(false);

  const all = proId === "todos";
  const pro = s.pro(proId);
  const mine = (b) => all || b.barbero_id === proId;

  const day = useMemo(
    () =>
      s.bookings
        .filter((b) => b.fecha === date && mine(b))
        .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.bookings, date, proId],
  );
  const blocks = s.blocks.filter(
    (k) => k.fecha === date && (!k.barbero_id || all || k.barbero_id === proId),
  );
  const gaps =
    !all && pro
      ? gapsFor({ barber: pro, dateISO: date, busy: s.busy, now: s.now })
      : [];

  const live = day.filter(isActive);
  const done = day.filter((b) => b.estado === "completado");
  const cancelled = day.filter((b) => b.estado === "cancelado");

  // Línea del día: turnos, bloqueos, huecos y "ahora"
  const items = useMemo(() => {
    const list = [
      ...day
        .filter((b) => b.estado !== "cancelado")
        .map((b) => ({ kind: "booking", at: b.hora_inicio, b })),
      ...blocks.map((k) => ({
        kind: "block",
        at: k.hora_inicio || "00:00",
        k,
      })),
      ...gaps.map((g) => ({ kind: "gap", at: g.desde, g })),
    ];
    if (date === today && list.length)
      list.push({ kind: "now", at: toHHMM(nowMinutes(s.now)) });
    return list.sort(
      (a, b) => a.at.localeCompare(b.at) || (a.kind === "now" ? -1 : 1),
    );
  }, [day, blocks, gaps, date, today, s.now]);

  // Tira de días: hoy y las próximas dos semanas, con cuántos turnos tiene cada uno
  const strip = useMemo(() => {
    const days = Array.from({ length: 14 }, (_, i) => addDaysISO(today, i));
    if (!days.includes(date)) days.unshift(date);
    return days.map((iso) => ({
      iso,
      n: s.bookings.filter((b) => b.fecha === iso && isActive(b) && mine(b))
        .length,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, date, s.bookings, proId]);

  const summary = [
    `${live.length} ${live.length === 1 ? "turno" : "turnos"}`,
    done.length
      ? `${done.length} ${done.length === 1 ? "atendido" : "atendidos"}`
      : null,
    gaps.length
      ? `${fmtDuration(gaps.reduce((t, g) => t + g.minutos, 0))} libre`
      : null,
  ].filter(Boolean);

  return (
    <section aria-labelledby="ag-h" className="space-y-5">
      <div>
        <h1 id="ag-h" className="text-[34px] leading-none sm:text-[40px]">
          {dayTitle(date, today)}
        </h1>
        <p className="mt-2 text-[15px] text-ink2">
          {fmtDayLong(date)}. {summary.join(", ")}.
        </p>
      </div>

      {/* Días */}
      <div
        className="-mx-4 flex items-stretch gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
        role="group"
        aria-label="Elegir día"
      >
        {strip.map(({ iso, n }) => {
          const d = parseISO(iso);
          const sel = iso === date;
          const label =
            iso === today
              ? "Hoy"
              : iso === addDaysISO(today, 1)
                ? "Mañana"
                : DAY_SHORT[d.getUTCDay()];
          return (
            <button
              key={iso}
              type="button"
              onClick={() => setDate(iso)}
              aria-pressed={sel}
              aria-label={`${fmtDayLong(iso)}, ${n} turnos`}
              className={`flex min-w-[62px] shrink-0 flex-col items-center rounded-ctl border px-2 py-2 transition-colors ${
                sel
                  ? "border-ink bg-ink text-paper"
                  : "border-line bg-card text-ink hover:border-ink3"
              }`}
            >
              <span
                className={`text-[13px] ${sel ? "text-paper/75" : "text-ink3"}`}
              >
                {label}
              </span>
              <span className="num text-[22px] font-bold leading-tight">
                {d.getUTCDate()}
              </span>
              <span
                className={`text-[12px] ${n ? (sel ? "text-glow" : "font-semibold text-brand") : sel ? "text-paper/50" : "text-ink3"}`}
              >
                {n ? `${n} ${n === 1 ? "turno" : "turnos"}` : "libre"}
              </span>
            </button>
          );
        })}
        <label className="relative flex min-w-[62px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-ctl border border-dashed border-line2 px-2 text-[12px] text-ink2 hover:border-ink3">
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
          Otro día
          <input
            type="date"
            aria-label="Ir a otra fecha"
            className="absolute inset-0 cursor-pointer opacity-0"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </label>
      </div>

      {/* Barberos (solo el dueño ve a todos) */}
      {isAdmin && activePros.length > 1 && (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={`Filtrar por ${s.words.pro}`}
        >
          <button
            type="button"
            className="chip"
            aria-pressed={all}
            onClick={() => setProId("todos")}
          >
            Todos
          </button>
          {activePros.map((b) => (
            <button
              key={b.id}
              type="button"
              className="chip !pl-1.5"
              aria-pressed={proId === b.id}
              onClick={() => setProId(b.id)}
            >
              <Avatar pro={b} size={28} />
              {b.nombre.split(" ")[0]}
            </button>
          ))}
        </div>
      )}

      <ol className="space-y-2" aria-label="Turnos del día">
        {items.length === 0 && (
          <li className="card flex flex-col items-center gap-3 px-5 py-8 text-center">
            <p className="text-ink2">
              {pro && !gaps.length
                ? `${pro.nombre.split(" ")[0]} no trabaja este día.`
                : "No hay turnos este día."}
            </p>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                s.openNew({ fecha: date, barbero_id: all ? undefined : proId })
              }
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Cargar un turno
            </button>
          </li>
        )}
        {items.map((it) => {
          if (it.kind === "now") return <NowLine key="now" at={it.at} />;
          if (it.kind === "gap")
            return (
              <GapRow
                key={`g${it.g.desde}`}
                g={it.g}
                onFill={() => setGap(it.g)}
              />
            );
          if (it.kind === "block")
            return (
              <li
                key={it.k.id}
                className="flex items-center gap-3 rounded-card border border-dashed border-line2 px-4 py-3 text-ink2"
              >
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="num text-[18px]">
                  {it.k.hora_inicio
                    ? `${it.k.hora_inicio} a ${it.k.hora_fin}`
                    : "Todo el día"}
                </span>
                <span className="min-w-0 flex-1 truncate">{it.k.motivo}</span>
                {(isAdmin || it.k.barbero_id) && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => s.act.deleteBlock(it.k.id)}
                  >
                    Quitar
                  </button>
                )}
              </li>
            );
          return (
            <BookingRow
              key={it.b.id}
              b={it.b}
              showPro={all}
              onOpen={() => setOpenBooking(it.b)}
            />
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {cancelled.length > 0 ? (
          <details className="text-ink2">
            <summary className="min-h-11 cursor-pointer py-2 text-[15px]">
              {cancelled.length} cancelado{cancelled.length > 1 ? "s" : ""}
            </summary>
            <ul className="mt-1 space-y-1">
              {cancelled.map((b) => (
                <li key={b.id} className="flex gap-3 px-1 text-[15px]">
                  <span className="num">{b.hora_inicio}</span>
                  <span className="line-through">{b.cliente_nombre}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <span />
        )}
        {!all && pro && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setBlockOpen(true)}
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            Bloquear un horario
          </button>
        )}
      </div>

      <BookingSheet
        booking={openBooking && s.bookings.find((b) => b.id === openBooking.id)}
        onClose={() => setOpenBooking(null)}
      />
      <FillGapSheet
        gap={gap}
        pro={pro}
        date={date}
        onClose={() => setGap(null)}
      />
      <BlockSheet
        open={blockOpen}
        pro={pro}
        date={date}
        onClose={() => setBlockOpen(false)}
      />
    </section>
  );
}

function NowLine({ at }) {
  return (
    <li
      className="relative flex items-center gap-2 py-1"
      aria-label={`Ahora, ${at}`}
    >
      <span
        className="pulse-now h-2.5 w-2.5 rounded-full bg-brand"
        aria-hidden="true"
      />
      <span className="num text-[16px] font-bold text-brand">{at}</span>
      <span className="h-0.5 flex-1 bg-brand" aria-hidden="true" />
    </li>
  );
}

function GapRow({ g, onFill }) {
  return (
    <li>
      <button
        type="button"
        onClick={onFill}
        className="flex w-full items-center gap-3 rounded-card border border-dashed border-line2 px-4 py-2.5 text-left text-ink2 transition-colors hover:border-brand hover:text-ink"
      >
        <span className="num text-[17px]">
          {g.desde} a {g.hasta}
        </span>
        <span className="flex-1 text-[14px]">
          Libre {fmtDuration(g.minutos)}
        </span>
        <span className="text-[14px] font-semibold text-brand">Llenar</span>
      </button>
    </li>
  );
}

function BookingRow({ b, showPro, onOpen }) {
  const s = useStaff();
  const client = s.clients.find((c) => c.telefono === b.cliente_telefono);
  const note = b.notas;
  const dim = b.estado === "completado" || b.estado === "no_asistio";
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`card flex w-full items-stretch gap-3 p-3 text-left transition-colors hover:border-ink3 ${""} ${dim ? "opacity-65" : ""}`}
      >
        <div className="flex w-[64px] shrink-0 items-center border-r border-line pr-2">
          <p className="num text-[22px] font-bold leading-none">
            {b.hora_inicio}
          </p>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {showPro && <Avatar pro={s.pro(b.barbero_id)} size={22} />}
            <p className="truncate font-semibold">{b.cliente_nombre}</p>
          </div>
          <p className="truncate text-[15px] text-ink2">{b.servicio_nombre}</p>
          {note && (
            <p className="mt-0.5 line-clamp-1 text-[14px] text-ink3">{note}</p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end justify-between gap-1">
          <StatusPill estado={b.estado} />
          {client?.faltas >= 2 && (
            <span className="text-[12px] font-semibold text-signal">
              Faltó {client.faltas} veces
            </span>
          )}
        </div>
      </button>
    </li>
  );
}
