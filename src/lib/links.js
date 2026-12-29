import { businessToUtc, fmtDay, fmtDayLong } from "./time.js";
import { normalizePhoneAR } from "./validate.js";

const firstName = (n) => String(n || "").trim().split(" ")[0];

export function waLink(phone, text) {
  const p = normalizePhoneAR(phone);
  if (!p) return null;
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

// Link para dejar reseña: solo https y solo dominios de Google (no se puede usar para mandar a otro sitio).
const REVIEW_HOSTS = new Set(["g.page", "maps.app.goo.gl", "goo.gl", "search.google.com", "www.google.com", "google.com", "maps.google.com"]);
export function safeReviewLink(value) {
  try {
    const u = new URL(String(value || "").trim());
    if (u.protocol !== "https:" || !REVIEW_HOSTS.has(u.hostname) || u.username || u.password || u.toString().length > 200) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Usuario de Instagram validado (solo letras, números, punto y guion bajo) y su URL. */
export function safeInstagram(value) {
  const handle = String(value || "").trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_.]{1,30}$/.test(handle)) return null;
  return { handle: `@${handle}`, url: `https://www.instagram.com/${handle}/` };
}

// Mensajes listos: el profesional solo toca "enviar" en WhatsApp.
export const messages = {
  // Recordatorio automático (el mismo texto arma la plantilla de WhatsApp Business del servidor)
  autoReminder: (b, cfg, minutes = 60) =>
    `Hola ${firstName(b.cliente_nombre)}! Te esperamos ${minutes >= 60 ? (minutes === 60 ? "en 1 hora" : `en ${minutes / 60} horas`) : `en ${minutes} minutos`} en ${cfg.nombre_negocio}, a las ${b.hora_inicio}, para tu ${String(b.servicio_nombre).toLowerCase()}. Si no llegás, avisanos por acá así liberamos el horario.`,
  askReview: (b, cfg, link) =>
    `Hola ${firstName(b.cliente_nombre)}! Gracias por venir a ${cfg.nombre_negocio}. Si te gustó cómo quedó, ¿nos dejás una reseña en Google? Nos ayuda un montón: ${link}`,
  wantPlan: (plan, cfg) => `Hola! Me interesa el ${plan.nombre} de ${cfg.nombre_negocio}. ¿Cómo me sumo?`,
  wantProduct: (p, cfg) => `Hola! Quiero el producto ${p.nombre} de ${cfg.nombre_negocio}. ¿Me lo guardan para retirar en el local?`,
  offerGap: (c, gap, dateISO, cfg) =>
    `Hola ${firstName(c.nombre)}! Te escribimos de ${cfg.nombre_negocio}: se nos liberó un horario ${fmtDay(dateISO).toLowerCase()} a las ${gap.desde}. ¿Lo querés? Respondé y te lo guardamos.`,
  running: (b, cfg, minutes) =>
    `Hola ${firstName(b.cliente_nombre)}, te escribimos de ${cfg.nombre_negocio}: vamos unos ${minutes} minutos atrasados con tu turno de las ${b.hora_inicio}. ¡Perdón y gracias por la paciencia!`,
  toShop: (b, cfg, proName) =>
    `Hola! Saqué el turno ${b.codigo}: ${b.servicio_nombre} con ${proName}, ${fmtDayLong(b.fecha)} a las ${b.hora_inicio}.`,
  comeBack: (c, cfg, link) =>
    `Hola ${firstName(c.nombre)}! Hace rato que no te vemos por ${cfg.nombre_negocio}. ¿Te reservamos un turno? Lo sacás en un minuto acá: ${link}`,
  loyalty: (c, cfg, link) =>
    `Hola ${firstName(c.nombre)}! Gracias por elegir siempre ${cfg.nombre_negocio}. Tu próxima visita tiene el beneficio de cliente fiel. Sacá tu turno acá: ${link}`,
  birthday: (c, cfg, link) =>
    `¡Feliz cumpleaños, ${firstName(c.nombre)}! Te saludamos de ${cfg.nombre_negocio}. Tenés un regalo en tu próxima visita: sacá tu turno acá ${link}`,
  ask: (cfg) => `Hola ${cfg.nombre_negocio}! Quería consultar por un turno.`,
};

const calStamp = (d, t) => businessToUtc(d, t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function googleCalendarUrl(b, cfg, proName) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `${b.servicio_nombre} en ${cfg.nombre_negocio}`,
    dates: `${calStamp(b.fecha, b.hora_inicio)}/${calStamp(b.fecha, b.hora_fin)}`,
    details: `Con ${proName}. Código ${b.codigo}`,
    location: `${cfg.direccion}, ${cfg.ciudad}`,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

const icsEscape = (s) => String(s).replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\r?\n/g, "\\n");

export function downloadIcs(b, cfg, proName) {
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Agenda//Turnos//ES",
    "BEGIN:VEVENT",
    `UID:${b.codigo}-${b.fecha}@agenda`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART:${calStamp(b.fecha, b.hora_inicio)}`,
    `DTEND:${calStamp(b.fecha, b.hora_fin)}`,
    `SUMMARY:${icsEscape(`${b.servicio_nombre} en ${cfg.nombre_negocio}`)}`,
    `LOCATION:${icsEscape(`${cfg.direccion}, ${cfg.ciudad}`)}`,
    `DESCRIPTION:${icsEscape(`Con ${proName}. Código ${b.codigo}`)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Turno",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  saveBlob(new Blob([ics], { type: "text/calendar;charset=utf-8" }), `turno-${b.codigo}.ics`);
}

export const mapsUrl = (cfg) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cfg.direccion}, ${cfg.ciudad}`)}`;

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** CSV protegido contra inyección de fórmulas al abrirlo en Excel. */
export function exportCsv(rows, filename) {
  const esc = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(";")).join("\r\n");
  saveBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
}
