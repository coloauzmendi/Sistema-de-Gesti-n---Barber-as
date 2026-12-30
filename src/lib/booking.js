import {
  addDaysISO,
  businessToUtc,
  nowMinutes,
  todayISO,
  toHHMM,
  toMin,
  weekday,
} from "./time.js";

export const ACTIVE_STATES = new Set(["confirmado", "en_silla", "completado"]);
export const isActive = (b) => ACTIVE_STATES.has(b.estado);

export const STATUS = {
  confirmado: { label: "Confirmado", tone: "ok" },
  en_silla: { label: "En la silla", tone: "live" },
  completado: { label: "Atendido", tone: "done" },
  cancelado: { label: "Cancelado", tone: "off" },
  no_asistio: { label: "No vino", tone: "bad" },
};

export const PAY_METHODS = [
  { id: "efectivo", label: "Efectivo" },
  { id: "transferencia", label: "Transferencia" },
  { id: "tarjeta", label: "Tarjeta" },
];

/** Seña que quedó para el local porque el cliente no vino. */
export const keptDeposit = (b) =>
  b.estado === "no_asistio" && b.sena_estado === "pagada" ? Number(b.sena_monto) || 0 : 0;

/** ¿Cambiar el turno a este servicio se saltearía la seña? (igual que publico_reprogramar en la base) */
export function skipsDeposit(booking, service, config) {
  if (!config?.pagos_online || service.id === booking.servicio_id) return false;
  const needed = Math.min(Number(service.sena) || 0, Number(service.precio) || 0);
  const covered = ["pagada", "pendiente"].includes(booking.sena_estado) ? Number(booking.sena_monto) || 0 : 0;
  return needed > covered;
}

// Vocabulario por rubro: el mismo sistema sirve a barberías, peluquerías y centros de estética.
export const RUBROS = {
  barberia: { pro: "barbero", pros: "barberos", Pro: "Barbero", Pros: "Barberos", local: "barbería" },
  peluqueria: { pro: "estilista", pros: "estilistas", Pro: "Estilista", Pros: "Estilistas", local: "peluquería" },
  estetica: { pro: "profesional", pros: "profesionales", Pro: "Profesional", Pros: "Profesionales", local: "centro" },
};
export const vocab = (config) => RUBROS[config?.rubro] || RUBROS.barberia;

export function formatARS(amount) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

/**
 * Lista de ocupación SIN datos personales: lo único que la web pública necesita
 * para calcular horarios libres. Mezcla turnos activos y bloqueos.
 */
export function buildBusy(bookings = [], blocks = []) {
  const busy = [];
  for (const b of bookings) {
    if (b.estado === "cancelado" || b.estado === "no_asistio") continue;
    busy.push({ barbero_id: b.barbero_id, fecha: b.fecha, desde: b.hora_inicio, hasta: b.hora_fin, ref: b.id });
  }
  for (const k of blocks) {
    busy.push({
      barbero_id: k.barbero_id || null,
      fecha: k.fecha,
      desde: k.hora_inicio || "00:00",
      hasta: k.hora_fin || "23:59",
      ref: k.id,
    });
  }
  return busy;
}

export function windowsFor(barber, dateISO) {
  const day = barber?.horarios?.[weekday(dateISO)];
  if (!day?.activo) return [];
  return [day.manana, day.tarde]
    .filter((w) => Array.isArray(w) && w.length === 2 && w[0] < w[1])
    .map(([a, b]) => [toMin(a), toMin(b)]);
}

export function isDayClosed(busy, dateISO) {
  return busy.some((r) => !r.barbero_id && r.fecha === dateISO && r.desde === "00:00" && r.hasta === "23:59");
}

/**
 * Horarios libres reales de un profesional para una fecha y duración.
 * Respeta horario partido, bloqueos, turnos tomados y la antelación mínima.
 */
export function slotsFor({ barber, dateISO, duration, busy, config, excludeRef = null, now = new Date() }) {
  if (!barber?.activo || !duration) return [];
  const today = todayISO(now);
  if (dateISO < today) return [];
  const maxDays = Number(config?.dias_max_reserva) || 30;
  if (dateISO > addDaysISO(today, maxDays)) return [];

  const step = Number(config?.intervalo_minutos) || 30;
  const minStart = dateISO === today ? nowMinutes(now) + (Number(config?.antelacion_min_horas) || 0) * 60 : -1;
  const taken = busy
    .filter(
      (r) => r.fecha === dateISO && r.ref !== excludeRef && (!r.barbero_id || r.barbero_id === barber.id),
    )
    .map((r) => [toMin(r.desde), toMin(r.hasta)]);

  const out = [];
  for (const [ws, we] of windowsFor(barber, dateISO)) {
    for (let t = ws; t + duration <= we; t += step) {
      if (t < minStart) continue;
      const end = t + duration;
      if (taken.some(([s, e]) => t < e && end > s)) continue;
      out.push({ hora: toHHMM(t), hora_fin: toHHMM(end), barbero_id: barber.id, tarde: t >= 14 * 60 });
    }
  }
  return out;
}

/** "Cualquiera": une los horarios y asigna al profesional con menos turnos ese día. */
export function slotsForAny({ barbers, dateISO, duration, busy, config, excludeRef, now }) {
  const load = {};
  for (const r of busy) if (r.fecha === dateISO && r.barbero_id) load[r.barbero_id] = (load[r.barbero_id] || 0) + 1;
  const map = new Map();
  for (const barber of barbers.filter((b) => b.activo)) {
    for (const s of slotsFor({ barber, dateISO, duration, busy, config, excludeRef, now })) {
      const prev = map.get(s.hora);
      if (!prev || (load[barber.id] || 0) < (load[prev.barbero_id] || 0)) map.set(s.hora, s);
    }
  }
  return [...map.values()].sort((a, b) => a.hora.localeCompare(b.hora));
}

/** El primer horario libre en los próximos días, para el atajo "el próximo que haya". */
export function firstAvailable({ barbers, barberId = "any", duration, busy, config, days = 14, now = new Date() }) {
  const today = todayISO(now);
  for (let i = 0; i < days; i += 1) {
    const dateISO = addDaysISO(today, i);
    const list =
      barberId === "any"
        ? slotsForAny({ barbers, dateISO, duration, busy, config, now })
        : slotsFor({ barber: barbers.find((b) => b.id === barberId), dateISO, duration, busy, config, now });
    if (list.length) return { dateISO, slot: list[0] };
  }
  return null;
}

/** Huecos libres del día de un profesional (para "llenar huecos"). */
export function gapsFor({ barber, dateISO, busy, minGap = 30, now = new Date() }) {
  const taken = busy
    .filter((r) => r.fecha === dateISO && (!r.barbero_id || r.barbero_id === barber.id))
    .map((r) => [toMin(r.desde), toMin(r.hasta)])
    .sort((a, b) => a[0] - b[0]);
  const floor = dateISO === todayISO(now) ? nowMinutes(now) : -1;
  const gaps = [];
  for (const [ws, we] of windowsFor(barber, dateISO)) {
    let cursor = Math.max(ws, floor);
    for (const [s, e] of taken) {
      if (e <= cursor || s >= we) continue;
      if (s > cursor && s - cursor >= minGap) gaps.push([cursor, Math.min(s, we)]);
      cursor = Math.max(cursor, e);
    }
    if (we - cursor >= minGap) gaps.push([cursor, we]);
  }
  return gaps.map(([a, b]) => ({ desde: toHHMM(a), hasta: toHHMM(b), minutos: b - a }));
}

export function canClientCancel(booking, config, now = Date.now()) {
  if (!booking || booking.estado !== "confirmado") return false;
  const at = businessToUtc(booking.fecha, booking.hora_inicio).getTime();
  return at - now >= (Number(config?.cancelacion_min_horas) || 0) * 3600000;
}

export const endTime = (start, duration) => toHHMM(toMin(start) + Number(duration));

export function overlapsAny(busy, { barbero_id, fecha, desde, hasta, excludeRef }) {
  const s = toMin(desde);
  const e = toMin(hasta);
  return busy.some(
    (r) =>
      r.fecha === fecha &&
      r.ref !== excludeRef &&
      (!r.barbero_id || r.barbero_id === barbero_id) &&
      s < toMin(r.hasta) &&
      e > toMin(r.desde),
  );
}
