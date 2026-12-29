// Fechas y horas siempre en la zona horaria del negocio, sin depender del
// reloj/zona del dispositivo del cliente.
export const BUSINESS_TIME_ZONE = "America/Argentina/Buenos_Aires";

export const DAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const DAY_LONG = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
export const MONTH_SHORT = [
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

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const clockFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: BUSINESS_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const wallFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const partsOf = (fmt, date) =>
  Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));

export function todayISO(date = new Date()) {
  const p = partsOf(dateFmt, date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Minutos desde medianoche, en la hora del negocio. */
export function nowMinutes(date = new Date()) {
  const p = partsOf(clockFmt, date);
  return Number(p.hour) * 60 + Number(p.minute);
}

export function addDaysISO(baseISO, days) {
  const [y, m, d] = baseISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDays(fromISO, toISO) {
  return Math.round((parseISO(toISO) - parseISO(fromISO)) / 86400000);
}

export function parseISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export const weekday = (iso) => parseISO(iso).getUTCDay();

export function isValidISODate(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return parseISO(iso).toISOString().slice(0, 10) === iso;
}

export function isValidTime(hhmm) {
  return typeof hhmm === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm);
}

export function toMin(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
}

export function toHHMM(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function fmtDay(iso, today = todayISO()) {
  if (iso === today) return "Hoy";
  if (iso === addDaysISO(today, 1)) return "Mañana";
  const dt = parseISO(iso);
  return `${DAY_SHORT[dt.getUTCDay()]} ${dt.getUTCDate()} ${MONTH_SHORT[dt.getUTCMonth()]}`;
}

export function fmtDayLong(iso) {
  const dt = parseISO(iso);
  return `${DAY_LONG[dt.getUTCDay()]} ${dt.getUTCDate()} de ${MONTH_SHORT[dt.getUTCMonth()]}`;
}

export function fmtDuration(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Convierte fecha + hora del negocio a un instante UTC real. */
export function businessToUtc(dateISO, hhmm) {
  const [y, mo, d] = dateISO.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const target = Date.UTC(y, mo - 1, d, h, mi);
  let ts = target;
  for (let i = 0; i < 3; i += 1) {
    const p = partsOf(wallFmt, new Date(ts));
    const seen = Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour),
      Number(p.minute),
    );
    ts += target - seen;
  }
  return new Date(ts);
}
