// Validación y saneamiento de todo lo que escribe una persona.
// La base de datos vuelve a validar lo mismo: esto es la primera barrera,
// no la única.

export const LIMITS = {
  name: 60,
  phone: 20,
  email: 120,
  note: 280,
  short: 80,
  long: 400,
};

// Quita caracteres de control y espacios repetidos, y recorta a un máximo.
export function cleanText(value, max = LIMITS.short) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Nombre para comparar: minúsculas, sin tildes y con un solo espacio. */
export function nameKey(value) {
  return cleanText(value, LIMITS.name).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Nombre y apellido: al menos dos palabras con letras. */
export function isFullName(value) {
  const words = nameKey(value).split(" ").filter((w) => /\p{L}{2}/u.test(w));
  return isValidName(value) && words.length >= 2;
}

export function isValidName(value) {
  const v = cleanText(value, LIMITS.name);
  return v.length >= 2 && /\p{L}/u.test(v);
}

/** Normaliza un celular argentino al formato de WhatsApp (549 + área + número). */
export function normalizePhoneAR(raw) {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("549")) d = d.slice(3);
  else if (d.startsWith("54")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  // Prefijo "15" después del código de área (ej: 341 15 555-1234)
  const m = d.match(/^(\d{2,4})15(\d{6,8})$/);
  if (m && (m[1] + m[2]).length === 10) d = m[1] + m[2];
  if (d.length !== 10) return "";
  return `549${d}`;
}

export function formatPhone(raw) {
  const d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("549") && d.length === 13) {
    const l = d.slice(3);
    return `${l.slice(0, 3)} ${l.slice(3, 6)}-${l.slice(6)}`;
  }
  return d ? d : "Sin teléfono";
}

export function isValidEmail(value) {
  const v = cleanText(value, LIMITS.email);
  return v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

// Códigos de turno: 6 caracteres sin letras ambiguas (0/O, 1/I/L).
// ~887 millones de combinaciones, generados con el generador criptográfico.
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function randomCode(length = 6) {
  const out = [];
  const buf = new Uint8Array(length * 2);
  while (out.length < length) {
    crypto.getRandomValues(buf);
    for (const b of buf) {
      // Rechazo para evitar sesgo de módulo
      if (b < 248 && out.length < length) out.push(CODE_ALPHABET[b % 31]);
    }
  }
  return out.join("");
}

export function normalizeCode(raw) {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 8);
}

/**
 * Identificador aleatorio (UUID v4). crypto.randomUUID solo existe en conexiones seguras (https o localhost):
 * abierto desde el celular por la red local (http://192.168...) no está, así que se arma con getRandomValues,
 * que sí funciona en cualquier contexto y es igual de seguro.
 */
export function uid(prefix) {
  if (typeof crypto.randomUUID === "function") return `${prefix}-${crypto.randomUUID()}`;
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${prefix}-${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Solo permite enlaces http(s) o wa.me construidos por nosotros. */
export function safeHref(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.toString() : "#";
  } catch {
    return "#";
  }
}

/** Cumpleaños como "MM-DD" (sin año: no hace falta saber la edad). Devuelve "" si no es válido. */
export function cleanBirthday(value) {
  const m = /^(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!m) return "";
  const mes = Number(m[1]);
  const dia = Number(m[2]);
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
  return max && dia >= 1 && dia <= max ? `${m[1]}-${m[2]}` : "";
}
