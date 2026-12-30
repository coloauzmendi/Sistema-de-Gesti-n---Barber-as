// Capa de datos única con dos motores:
//  - Supabase (producción): la web pública solo usa funciones RPC que validan
//    en el servidor; el equipo entra con Supabase Auth y lo protege RLS.
//  - Demo local: todo en este navegador, con las MISMAS reglas de validación.
import { isSupabaseEnabled, supabase } from "./supabase.js";
import { blobToDataUrl, toWebp } from "./photo.js";
import { buildSeedState, DEMO_STAFF } from "../data/seed.js";
import {
  buildBusy,
  canClientCancel,
  endTime,
  overlapsAny,
  skipsDeposit,
  slotsFor,
} from "./booking.js";
import {
  addDaysISO,
  businessToUtc,
  isValidISODate,
  isValidTime,
  todayISO,
} from "./time.js";
import {
  cleanBirthday,
  cleanText,
  isFullName,
  isValidName,
  LIMITS,
  nameKey,
  normalizeCode,
  normalizePhoneAR,
  randomCode,
  uid,
} from "./validate.js";

export const mode = isSupabaseEnabled ? "supabase" : "demo";

const ok = (data) => ({ ok: true, data });
const fail = (error) => ({ ok: false, error });

// Mensajes de error para personas, sin filtrar detalles internos de la base.
const strongPassword = (p) =>
  typeof p === "string" &&
  p.length >= 10 &&
  p.length <= 72 &&
  /[a-zA-Z]/.test(p) &&
  /\d/.test(p);

function friendly(err) {
  const msg = String(err?.message || err || "");
  if (/no_solapamiento|ocupado|23P01/i.test(msg))
    return "Ese horario se acaba de ocupar. Elegí otro.";
  if (/limite|too many|rate/i.test(msg))
    return "Hiciste demasiados intentos. Esperá unos minutos.";
  if (/no encontrado|not found/i.test(msg))
    return "No encontramos un turno con esos datos.";
  if (/cancelacion|plazo/i.test(msg))
    return "Ya pasó el plazo para cancelar online. Escribinos por WhatsApp.";
  if (/invalid login|credentials/i.test(msg))
    return "Correo o contraseña incorrectos.";
  if (/jwt|permission|policy|42501/i.test(msg))
    return "Tu sesión no tiene permiso para esto. Volvé a entrar.";
  if (/fetch|network/i.test(msg))
    return "Sin conexión. Revisá internet y probá de nuevo.";
  if (/^[A-ZÁÉÍÓÚ¿¡][^{}<>]{4,140}$/.test(msg) && !/[_]/.test(msg)) return msg; // mensajes nuestros (raise exception)
  return "No se pudo completar. Probá de nuevo.";
}

// Tablas simples que el equipo edita entero (alta, cambio y baja). Lista cerrada a propósito.
export const TABLES = [
  "gastos",
  "planes",
  "abonados",
  "pagos_abono",
  "productos",
];

const trimTime = (t) => (t ? String(t).slice(0, 5) : t);
const normRow = (b) => ({
  ...b,
  hora_inicio: trimTime(b.hora_inicio),
  hora_fin: trimTime(b.hora_fin),
});
const normBlock = (k) => ({
  ...k,
  hora_inicio: trimTime(k.hora_inicio),
  hora_fin: trimTime(k.hora_fin),
});

/* ------------------------------------------------------------------ */
/* Demo local                                                          */
/* ------------------------------------------------------------------ */
const KEY = "agenda_demo_v12";
let memory = null;

function db() {
  if (memory) return memory;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "null");
    if (parsed?.config && Array.isArray(parsed.bookings)) {
      memory = parsed;
      return memory;
    }
  } catch {
    /* datos corruptos: se regeneran */
  }
  memory = buildSeedState();
  persist();
  return memory;
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    /* almacenamiento bloqueado: se sigue en memoria */
  }
  window.dispatchEvent(new CustomEvent("agenda:change"));
}

const pause = () => new Promise((r) => setTimeout(r, 120));

// Límite de intentos para acciones públicas (en producción lo hace la base).
const attempts = new Map();
function rateLimited(key, max, windowMs) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  attempts.set(key, list);
  return list.length > max;
}

function publicSnapshot(state) {
  const today = todayISO();
  const horizon = addDaysISO(
    today,
    Number(state.config.dias_max_reserva) || 30,
  );
  return {
    config: state.config,
    services: state.services
      .filter((s) => s.activo)
      .sort((a, b) => a.orden - b.orden)
      .map((s) => ({ ...s, sena: state.config.pagos_online ? Number(s.sena) || 0 : 0 })),
    barbers: state.barbers
      .filter((b) => b.activo)
      .sort((a, b) => a.orden - b.orden)
      .map(
        ({
          id,
          nombre,
          iniciales,
          especialidad,
          foto,
          color,
          activo,
          orden,
          horarios,
        }) => ({
          id,
          nombre,
          iniciales,
          especialidad,
          foto: foto || "",
          color,
          activo,
          orden,
          horarios,
        }),
      ),
    productos: (state.productos || [])
      .filter((p) => p.activo)
      .map(({ id, nombre, descripcion, precio, foto, stock }) => ({
        id,
        nombre,
        descripcion,
        precio,
        foto,
        hay_stock: Number(stock) > 0,
      })),
    planes: (state.planes || [])
      .filter((p) => p.activo)
      .map(({ id, nombre, descripcion, precio, cortes_mes }) => ({
        id,
        nombre,
        descripcion,
        precio,
        cortes_mes,
      })),
    // Solo franjas ocupadas, sin nombres ni teléfonos.
    busy: buildBusy(state.bookings, state.blocks)
      .filter((r) => r.fecha >= today && r.fecha <= horizon)
      .map(({ barbero_id, fecha, desde, hasta }) => ({
        barbero_id,
        fecha,
        desde,
        hasta,
      })),
  };
}

/** Reglas de una reserva pública. Se repiten idénticas en SQL (publico_reservar). */
function validatePublicBooking(state, input, excludeRef = null) {
  const nombre = cleanText(input.nombre, LIMITS.name);
  const telefono = normalizePhoneAR(input.telefono);
  const notas = cleanText(input.notas, LIMITS.note);
  if (!isValidName(nombre)) return fail("Escribí tu nombre.");
  if (!telefono)
    return fail(
      "Revisá el WhatsApp: tiene que ser un celular con código de área.",
    );
  if (!isValidISODate(input.fecha) || !isValidTime(input.hora))
    return fail("Elegí un día y horario válidos.");
  const service = state.services.find(
    (s) => s.id === input.servicio_id && s.activo,
  );
  const barber = state.barbers.find(
    (b) => b.id === input.barbero_id && b.activo,
  );
  if (!service || !barber)
    return fail("Ese servicio o profesional ya no está disponible.");
  const busy = buildBusy(state.bookings, state.blocks);
  const free = slotsFor({
    barber,
    dateISO: input.fecha,
    duration: service.duracion_min,
    busy,
    config: state.config,
    excludeRef,
  });
  if (!free.some((x) => x.hora === input.hora))
    return fail("Ese horario se acaba de ocupar. Elegí otro.");
  const active = state.bookings.filter(
    (b) =>
      b.cliente_telefono === telefono &&
      b.estado === "confirmado" &&
      b.fecha >= todayISO() &&
      b.id !== excludeRef,
  );
  if (active.length >= 3)
    return fail("Ya tenés 3 turnos pendientes. Cancelá uno para sacar otro.");
  return ok({ nombre, telefono, notas, service, barber });
}

function findByCodePhone(state, code, phone) {
  const c = normalizeCode(code);
  const p = normalizePhoneAR(phone);
  if (!c || !p) return null;
  return (
    state.bookings.find((b) => b.codigo === c && b.cliente_telefono === p) ||
    null
  );
}

const limitedView = (b) => ({
  servicio_nombre: b.servicio_nombre,
  barbero_id: b.barbero_id,
  fecha: b.fecha,
  hora_inicio: b.hora_inicio,
  estado: b.estado,
  editable: false,
});

const publicView = (b) => ({
  codigo: b.codigo,
  cliente_nombre: b.cliente_nombre,
  servicio_nombre: b.servicio_nombre,
  servicio_id: b.servicio_id,
  barbero_id: b.barbero_id,
  fecha: b.fecha,
  hora_inicio: b.hora_inicio,
  hora_fin: b.hora_fin,
  duracion_min: b.duracion_min,
  precio: b.precio,
  estado: b.estado,
  sena_monto: b.sena_monto || 0,
  sena_estado: b.sena_estado || null,
  sena_vence: b.sena_vence || null,
});

const demo = {
  async loadPublic() {
    await pause();
    return ok(publicSnapshot(db()));
  },

  async book(input) {
    await pause();
    if (rateLimited("book", 5, 10 * 60000))
      return fail("Hiciste demasiados intentos. Esperá unos minutos.");
    const state = db();
    const v = validatePublicBooking(state, input);
    if (!v.ok) return v;
    const { nombre, telefono, notas, service, barber } = v.data;
    let codigo = randomCode();
    while (state.bookings.some((b) => b.codigo === codigo))
      codigo = randomCode();
    const booking = {
      id: uid("trn"),
      codigo,
      cliente_nombre: nombre,
      cliente_telefono: telefono,
      barbero_id: barber.id,
      servicio_id: service.id,
      servicio_nombre: service.nombre,
      fecha: input.fecha,
      hora_inicio: input.hora,
      hora_fin: endTime(input.hora, service.duracion_min),
      duracion_min: service.duracion_min,
      precio: service.precio,
      estado: "confirmado",
      notas,
      origen: "web",
      cobrado: null,
      propina: 0,
      pago_metodo: null,
      recordado_en: null,
      creado_en: new Date().toISOString(),
    };
    // Seña online (igual que en la base): el horario queda tomado unos minutos hasta pagar
    const sena = state.config.pagos_online ? Math.min(Number(service.sena) || 0, service.precio) : 0;
    if (sena > 0) {
      booking.sena_monto = sena;
      booking.sena_estado = "pendiente";
      booking.sena_vence = new Date(Date.now() + (Number(state.config.sena_minutos) || 15) * 60000).toISOString();
    }
    state.bookings.push(booking);
    // Cumpleaños: se guarda la primera vez y no se pisa nunca
    const cumple = cleanBirthday(input.cumple);
    if (cumple && !state.fichas?.[telefono]?.cumple) {
      state.fichas = {
        ...(state.fichas || {}),
        [telefono]: { notas: "", ...(state.fichas?.[telefono] || {}), cumple },
      };
    }
    persist();
    return ok(publicView(booking));
  },
  // Demo: el pago con Mercado Pago se simula (no sale plata de ningún lado)
  async startPayment(code) {
    await pause();
    const state = db();
    const b = state.bookings.find((x) => x.codigo === code);
    if (!b || b.sena_estado !== "pendiente") return fail("Este turno ya no tiene una seña para pagar.");
    b.sena_estado = "pagada";
    b.sena_pago_id = String(Date.now());
    persist();
    return ok({ demo: true });
  },

  async lookup(code, phone) {
    await pause();
    if (rateLimited("lookup", 8, 10 * 60000))
      return fail("Hiciste demasiados intentos. Esperá unos minutos.");
    const b = findByCodePhone(db(), code, phone);
    return b
      ? ok(publicView(b))
      : fail("No encontramos un turno con ese código y WhatsApp.");
  },

  // "Mis turnos" por nombre y apellido. Muestra los próximos turnos con ese nombre;
  // solo trae el código (y deja cambiar o cancelar) de los que este celular reservó.
  async lookupByName(nombre, mine) {
    await pause();
    if (rateLimited("lookup", 10, 10 * 60000))
      return fail("Hiciste demasiados intentos. Esperá unos minutos.");
    if (!isFullName(nombre)) return fail("Escribí tu nombre y apellido.");
    const state = db();
    const key = nameKey(nombre);
    const today = todayISO();
    const list = state.bookings
      .filter(
        (b) =>
          b.estado === "confirmado" &&
          b.fecha >= today &&
          nameKey(b.cliente_nombre) === key,
      )
      .sort((a, b) =>
        (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio),
      )
      .slice(0, 6)
      .map((b) => {
        const own = (mine || []).find(
          (m) =>
            normalizeCode(m.codigo) === b.codigo &&
            normalizePhoneAR(m.telefono) === b.cliente_telefono,
        );
        return own
          ? { ...publicView(b), telefono: b.cliente_telefono, editable: true }
          : limitedView(b);
      });
    return ok(list);
  },

  async cancel(code, phone) {
    await pause();
    const state = db();
    const b = findByCodePhone(state, code, phone);
    if (!b) return fail("No encontramos un turno con ese código y WhatsApp.");
    if (!canClientCancel(b, state.config))
      return fail(
        "Ya pasó el plazo para cancelar online. Escribinos por WhatsApp.",
      );
    b.estado = "cancelado";
    persist();
    return ok(publicView(b));
  },

  async reschedule(code, phone, input) {
    await pause();
    const state = db();
    const b = findByCodePhone(state, code, phone);
    if (!b) return fail("No encontramos un turno con ese código y WhatsApp.");
    if (!canClientCancel(b, state.config))
      return fail("Ya pasó el plazo para cambiar el turno online.");
    const v = validatePublicBooking(
      state,
      { ...input, nombre: b.cliente_nombre, telefono: b.cliente_telefono },
      b.id,
    );
    if (!v.ok) return v;
    if (skipsDeposit(b, v.data.service, state.config))
      return fail(
        "Ese servicio se reserva con seña. Cancelá este turno y sacá uno nuevo.",
      );
    Object.assign(b, {
      barbero_id: v.data.barber.id,
      servicio_id: v.data.service.id,
      servicio_nombre: v.data.service.nombre,
      fecha: input.fecha,
      hora_inicio: input.hora,
      hora_fin: endTime(input.hora, v.data.service.duracion_min),
      duracion_min: v.data.service.duracion_min,
      precio: v.data.service.precio,
      recordado_en: null,
    });
    persist();
    return ok(publicView(b));
  },

  async joinWaitlist(input) {
    await pause();
    if (rateLimited("wait", 3, 10 * 60000))
      return fail("Hiciste demasiados intentos. Esperá unos minutos.");
    const state = db();
    const nombre = cleanText(input.nombre, LIMITS.name);
    const telefono = normalizePhoneAR(input.telefono);
    if (!isValidName(nombre) || !telefono || !input.consentimiento)
      return fail("Completá nombre, WhatsApp y aceptá que te contactemos.");
    if (!isValidISODate(input.fecha)) return fail("Fecha inválida.");
    const dup = state.waitlist.some(
      (w) =>
        w.cliente_telefono === telefono &&
        w.fecha === input.fecha &&
        w.estado === "pendiente",
    );
    if (!dup) {
      state.waitlist.push({
        id: uid("esp"),
        cliente_nombre: nombre,
        cliente_telefono: telefono,
        servicio_id: input.servicio_id || null,
        barbero_id: input.barbero_id || null,
        fecha: input.fecha,
        estado: "pendiente",
        creado_en: new Date().toISOString(),
      });
      persist();
    }
    return ok({ duplicate: dup });
  },

  /* ---------- equipo ---------- */
  async signIn(email, password) {
    await pause();
    if (rateLimited("login", 6, 5 * 60000))
      return fail("Demasiados intentos. Esperá 5 minutos.");
    const u = DEMO_STAFF.find(
      (x) => x.email === cleanText(email).toLowerCase() && x.clave === password,
    );
    if (!u) return fail("Correo o contraseña incorrectos.");
    const { clave: _omit, ...user } = u;
    sessionStorage.setItem("agenda_demo_session", JSON.stringify(user));
    return ok(user);
  },
  async signOut() {
    sessionStorage.removeItem("agenda_demo_session");
    return ok(true);
  },
  async getSession() {
    try {
      return ok(
        JSON.parse(sessionStorage.getItem("agenda_demo_session") || "null"),
      );
    } catch {
      return ok(null);
    }
  },
  async loadStaff() {
    await pause();
    const s = db();
    if (!s.accesos)
      s.accesos = DEMO_STAFF.filter((u) => u.barbero_id).map((u) => ({
        id: u.id,
        barbero_id: u.barbero_id,
        rol: u.rol,
        email: u.email,
      }));
    return ok({ ...s });
  },
  // Accesos del equipo: en la demo se simulan; en producción los crea la función "equipo".
  async manageAccess({ accion, barbero_id, email, clave }) {
    await pause();
    const state = db();
    state.accesos = state.accesos || [];
    const has = state.accesos.find((a) => a.barbero_id === barbero_id);
    if (accion === "crear") {
      if (has) return fail("Ese barbero ya tiene acceso.");
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(email || "")))
        return fail("Revisá el correo.");
      if (!strongPassword(clave))
        return fail(
          "La contraseña tiene que tener al menos 10 caracteres, con letras y números.",
        );
      state.accesos.push({
        id: uid("usr"),
        barbero_id,
        rol: "barbero",
        email: email.trim().toLowerCase(),
      });
    } else if (accion === "clave") {
      if (!strongPassword(clave))
        return fail(
          "La contraseña tiene que tener al menos 10 caracteres, con letras y números.",
        );
    } else if (accion === "quitar") {
      state.accesos = state.accesos.filter((a) => a.barbero_id !== barbero_id);
    }
    persist();
    return ok(true);
  },
  async sendPasswordReset() {
    await pause();
    return ok(true);
  },
  async setPassword() {
    return ok(true);
  },
  async createBooking(b) {
    const state = db();
    if (
      overlapsAny(buildBusy(state.bookings, []), {
        barbero_id: b.barbero_id,
        fecha: b.fecha,
        desde: b.hora_inicio,
        hasta: b.hora_fin,
      })
    ) {
      return fail("Ese horario se superpone con otro turno.");
    }
    let codigo = randomCode();
    while (state.bookings.some((x) => x.codigo === codigo))
      codigo = randomCode();
    const row = {
      ...b,
      id: uid("trn"),
      codigo,
      creado_en: new Date().toISOString(),
    };
    state.bookings.push(row);
    persist();
    return ok(row);
  },
  async updateBooking(id, patch) {
    const state = db();
    const b = state.bookings.find((x) => x.id === id);
    if (!b) return fail("Turno no encontrado.");
    const next = { ...b, ...patch };
    if (
      (patch.fecha || patch.hora_inicio || patch.estado) &&
      !["cancelado", "no_asistio"].includes(next.estado) &&
      overlapsAny(buildBusy(state.bookings, []), {
        barbero_id: next.barbero_id,
        fecha: next.fecha,
        desde: next.hora_inicio,
        hasta: next.hora_fin,
        excludeRef: id,
      })
    ) {
      return fail("Ese horario se superpone con otro turno.");
    }
    Object.assign(b, patch);
    // En producción lo hace un trigger de la base
    if (patch.estado === "completado" && !b.completado_en)
      b.completado_en = new Date().toISOString();
    persist();
    return ok(b);
  },
  async saveRow(table, row) {
    if (!TABLES.includes(table)) return fail("No se pudo guardar.");
    const state = db();
    const list = state[table] || (state[table] = []);
    const saved = { ...row, id: row.id || uid(table.slice(0, 3)) };
    const i = list.findIndex((x) => x.id === saved.id);
    if (i >= 0) list[i] = saved;
    else list.push({ ...saved, creado_en: new Date().toISOString() });
    persist();
    return ok(saved);
  },
  async deleteRow(table, id) {
    if (!TABLES.includes(table)) return fail("No se pudo borrar.");
    const state = db();
    state[table] = (state[table] || []).filter((x) => x.id !== id);
    if (table === "abonados")
      state.pagos_abono = (state.pagos_abono || []).filter(
        (p) => p.abonado_id !== id,
      );
    persist();
    return ok(true);
  },
  async sellProduct({ producto_id, cantidad, metodo }) {
    const state = db();
    const p = (state.productos || []).find((x) => x.id === producto_id);
    const n = Math.round(Number(cantidad));
    if (!p || !(n >= 1 && n <= 99))
      return fail("Elegí el producto y la cantidad.");
    if (Number(p.stock) < n) return fail(`Quedan ${p.stock} en stock.`);
    if (!["efectivo", "transferencia", "tarjeta"].includes(metodo))
      return fail("Elegí cómo pagó.");
    p.stock = Number(p.stock) - n;
    state.ventas = [
      ...(state.ventas || []),
      {
        id: uid("vta"),
        producto_id: p.id,
        nombre: p.nombre,
        cantidad: n,
        precio_unit: p.precio,
        metodo,
        fecha: todayISO(),
        creado_en: new Date().toISOString(),
      },
    ];
    persist();
    return ok(true);
  },
  async saveService(sv) {
    const state = db();
    const i = state.services.findIndex((x) => x.id === sv.id);
    if (i >= 0) state.services[i] = sv;
    else state.services.push(sv);
    persist();
    return ok(sv);
  },
  async saveBarber(br) {
    const state = db();
    const i = state.barbers.findIndex((x) => x.id === br.id);
    if (i >= 0) state.barbers[i] = br;
    else state.barbers.push(br);
    persist();
    return ok(br);
  },
  async createBlock(k) {
    const row = { ...k, id: uid("blk") };
    db().blocks.push(row);
    persist();
    return ok(row);
  },
  async uploadPhoto(file, folder) {
    if (!["barberos", "productos"].includes(folder))
      return fail("No se pudo subir la foto.");
    try {
      // En la demo la foto queda guardada en este navegador
      return ok(await blobToDataUrl(await toWebp(file, 600)));
    } catch (e) {
      return fail(e.message || "No se pudo subir la foto.");
    }
  },
  async deleteBooking(id) {
    const state = db();
    state.bookings = state.bookings.filter((b) => b.id !== id);
    persist();
    return ok(true);
  },
  async deleteBlock(id) {
    const state = db();
    state.blocks = state.blocks.filter((k) => k.id !== id);
    persist();
    return ok(true);
  },
  async saveConfig(cfg) {
    db().config = { ...cfg, id: 1 };
    persist();
    return ok(db().config);
  },
  async saveFicha(telefono, notas) {
    const state = db();
    state.fichas = {
      ...state.fichas,
      [telefono]: {
        ...(state.fichas[telefono] || {}),
        notas: cleanText(notas, LIMITS.long),
        actualizado_en: new Date().toISOString(),
      },
    };
    persist();
    return ok(true);
  },
  // Igual que public.completar_turnos_pasados(): el turno que ya terminó queda atendido y cobrado.
  async completePast() {
    const state = db();
    const now = Date.now();
    let n = 0;
    const done = state.bookings
      .filter((b) => ["confirmado", "en_silla"].includes(b.estado))
      .filter(
        (b) =>
          (businessToUtc(b.fecha, b.hora_fin)?.getTime() ?? Infinity) <= now,
      )
      .sort((a, b) =>
        (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio),
      );
    for (const b of done) {
      const mes = b.fecha.slice(0, 7);
      let metodo = (b.notas || "").includes("Paga por transferencia.")
        ? "transferencia"
        : "efectivo";
      const ab =
        b.cliente_telefono &&
        (state.abonados || []).find(
          (a) => a.activo && a.telefono === b.cliente_telefono,
        );
      const plan = ab && (state.planes || []).find((p) => p.id === ab.plan_id);
      const pagado =
        ab &&
        (state.pagos_abono || []).some(
          (p) => p.abonado_id === ab.id && p.mes === mes,
        );
      const usados = state.bookings.filter(
        (x) =>
          x.cliente_telefono === b.cliente_telefono &&
          x.pago_metodo === "abono" &&
          x.fecha.startsWith(mes),
      ).length;
      if (plan && pagado && plan.cortes_mes > usados) metodo = "abono";
      Object.assign(b, {
        estado: "completado",
        pago_metodo: metodo,
        cobrado: metodo === "abono" ? 0 : b.precio,
        completado_en: b.completado_en || new Date().toISOString(),
      });
      n++;
    }
    if (n) persist();
    return ok(n);
  },
  async updateWaitlist(id, estado) {
    const w = db().waitlist.find((x) => x.id === id);
    if (w) w.estado = estado;
    persist();
    return ok(true);
  },
  subscribe(onChange) {
    const handler = () => onChange();
    const storage = (e) => {
      if (e.key === KEY) {
        memory = null;
        onChange();
      }
    };
    window.addEventListener("storage", storage);
    window.addEventListener("agenda:change", handler);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("agenda:change", handler);
    };
  },
  resetDemo() {
    memory = buildSeedState();
    persist();
  },
};

/* ------------------------------------------------------------------ */
/* Supabase                                                            */
/* ------------------------------------------------------------------ */
const rpc = async (fn, args) => {
  const { data, error } = await supabase.rpc(fn, args);
  return error ? fail(friendly(error)) : ok(data);
};
const run = async (query) => {
  const { data, error } = await query;
  return error ? fail(friendly(error)) : ok(data);
};
const pubIn = (i) => ({
  p_servicio_id: i.servicio_id,
  p_barbero_id: i.barbero_id,
  p_fecha: i.fecha,
  p_hora: i.hora,
});
const normPublicBooking = (r) => {
  if (!r.ok) return r;
  // La base devuelve vacío cuando el código y el teléfono no coinciden
  return r.data
    ? ok(normRow(r.data))
    : fail("No encontramos un turno con ese código y WhatsApp.");
};

const cloud = {
  async loadPublic() {
    const r = await rpc("publico_agenda", {});
    if (!r.ok) return r;
    const d = r.data;
    return ok({
      config: d.config,
      services: d.servicios || [],
      barbers: d.profesionales || [],
      busy: (d.ocupado || []).map((x) => ({
        ...x,
        desde: trimTime(x.desde),
        hasta: trimTime(x.hasta),
      })),
      productos: d.productos || [],
      planes: d.planes || [],
    });
  },
  async book(i) {
    return normPublicBooking(
      await rpc("publico_reservar", {
        ...pubIn(i),
        p_nombre: cleanText(i.nombre, LIMITS.name),
        p_telefono: normalizePhoneAR(i.telefono),
        p_notas: cleanText(i.notas, LIMITS.note),
        p_cumple: cleanBirthday(i.cumple) || null,
      }),
    );
  },
  async startPayment(code, phone) {
    const { data, error } = await supabase.functions.invoke("pagos", {
      body: { accion: "crear", codigo: normalizeCode(code), telefono: normalizePhoneAR(phone) },
    });
    if (error) {
      let msg = "";
      try {
        msg = (await error.context?.json())?.error || "";
      } catch {
        /* sin cuerpo */
      }
      return fail(msg || "No se pudo abrir Mercado Pago. Probá de nuevo.");
    }
    const url = String(data?.url || "");
    // Solo se sale de la web hacia Mercado Pago, nunca a otra dirección
    if (!/^https:\/\/(www\.)?mercadopago\.com(\.ar)?\//.test(url))
      return fail("No se pudo abrir Mercado Pago. Probá de nuevo.");
    return ok({ url });
  },
  async lookupByName(nombre, mine) {
    const r = await rpc("publico_buscar_por_nombre", {
      p_nombre: cleanText(nombre, LIMITS.name),
      p_mios: (mine || []).slice(0, 10).map((m) => ({
        codigo: normalizeCode(m.codigo),
        telefono: normalizePhoneAR(m.telefono),
      })),
    });
    if (!r.ok) return r;
    return ok((r.data || []).map(normRow));
  },

  async lookup(code, phone) {
    return normPublicBooking(
      await rpc("publico_consultar", {
        p_codigo: normalizeCode(code),
        p_telefono: normalizePhoneAR(phone),
      }),
    );
  },
  async cancel(code, phone) {
    return normPublicBooking(
      await rpc("publico_cancelar", {
        p_codigo: normalizeCode(code),
        p_telefono: normalizePhoneAR(phone),
      }),
    );
  },
  async reschedule(code, phone, i) {
    return normPublicBooking(
      await rpc("publico_reprogramar", {
        p_codigo: normalizeCode(code),
        p_telefono: normalizePhoneAR(phone),
        ...pubIn(i),
      }),
    );
  },
  async joinWaitlist(i) {
    return rpc("publico_lista_espera", {
      p_nombre: cleanText(i.nombre, LIMITS.name),
      p_telefono: normalizePhoneAR(i.telefono),
      p_servicio_id: i.servicio_id || null,
      p_barbero_id: i.barbero_id || null,
      p_fecha: i.fecha,
      p_consentimiento: Boolean(i.consentimiento),
    });
  },

  async signIn(email, password) {
    const { error } = await supabase.auth.signInWithPassword({
      email: cleanText(email, LIMITS.email),
      password,
    });
    if (error) return fail(friendly(error));
    return cloud.getSession();
  },
  async signOut() {
    await supabase.auth.signOut();
    return ok(true);
  },
  async getSession() {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return ok(null);
    const { data: perfil, error } = await supabase
      .from("perfiles")
      .select("id, nombre, rol, barbero_id")
      .eq("id", data.session.user.id)
      .single();
    if (error || !perfil) {
      await supabase.auth.signOut();
      return fail(
        "Tu usuario no tiene acceso al equipo. Pedile al dueño que te dé de alta.",
      );
    }
    return ok({ ...perfil, email: data.session.user.email });
  },
  async loadStaff() {
    const since = addDaysISO(todayISO(), -400);
    const [cfg, srv, brb, blk, trn, fch, esp, prd, ...adm] = await Promise.all([
      supabase.from("configuracion").select("*").eq("id", 1).single(),
      supabase.from("servicios").select("*").order("orden"),
      supabase.from("barberos").select("*").order("orden"),
      supabase
        .from("bloqueos")
        .select("*")
        .gte("fecha", addDaysISO(todayISO(), -30)),
      supabase
        .from("turnos")
        .select("*")
        .gte("fecha", since)
        .order("fecha")
        .limit(20000),
      supabase.from("clientes").select("telefono, notas, actualizado_en"),
      supabase.from("lista_espera").select("*").gte("fecha", todayISO()),
      supabase.from("productos").select("*").order("nombre"),
      // Lo que sigue solo lo puede leer el dueño (RLS): para un barbero vuelve vacío
      supabase.from("gastos").select("*").gte("fecha", since),
      supabase.from("planes").select("*").order("precio"),
      supabase.from("abonados").select("*").order("nombre"),
      supabase.from("pagos_abono").select("*").gte("fecha", since),
      supabase.from("ventas").select("*").gte("fecha", since),
      supabase.from("perfiles").select("id, barbero_id, rol"),
    ]);
    const err = [cfg, srv, brb, blk, trn, fch, esp, prd, ...adm].find(
      (r) => r.error,
    );
    if (err) return fail(friendly(err.error));
    return ok({
      config: cfg.data,
      services: srv.data,
      barbers: brb.data,
      blocks: blk.data.map(normBlock),
      bookings: trn.data.map(normRow),
      fichas: Object.fromEntries(fch.data.map((f) => [f.telefono, f])),
      waitlist: esp.data,
      productos: prd.data,
      gastos: adm[0].data,
      planes: adm[1].data,
      abonados: adm[2].data,
      pagos_abono: adm[3].data,
      ventas: adm[4].data,
      accesos: adm[5].data.filter((p) => p.rol === "barbero"),
    });
  },
  async manageAccess(body) {
    const { data, error } = await supabase.functions.invoke("equipo", { body });
    if (error) {
      let msg = "";
      try {
        msg = (await error.context?.json())?.error || "";
      } catch {
        /* sin cuerpo */
      }
      return fail(
        msg ||
          "No se pudo. Revisá que la función equipo esté publicada en Supabase.",
      );
    }
    return ok(data);
  },
  async sendPasswordReset(email) {
    if (rateLimited("reset", 3, 10 * 60000))
      return fail(
        "Ya te mandamos el correo. Esperá unos minutos antes de pedir otro.",
      );
    // La respuesta es la misma exista o no el correo: no deja averiguar quién tiene cuenta
    await supabase.auth.resetPasswordForEmail(
      cleanText(email, LIMITS.email).toLowerCase(),
      {
        redirectTo: `${window.location.origin}/?recuperar=1`,
      },
    );
    return ok(true);
  },
  async setPassword(password) {
    if (!strongPassword(password))
      return fail(
        "La contraseña tiene que tener al menos 10 caracteres, con letras y números.",
      );
    // El link del correo trae un token de un solo uso (sirve aunque se abra en otro celular)
    const q = new URLSearchParams(window.location.search);
    const tokenHash = q.get("token_hash");
    const { data: cur } = await supabase.auth.getSession();
    if (!cur.session && tokenHash) {
      const { error: vErr } = await supabase.auth.verifyOtp({
        token_hash: tokenHash.slice(0, 200),
        type: "recovery",
      });
      if (vErr) return fail("El link venció o ya se usó. Pedí uno nuevo.");
    } else if (!cur.session) {
      return fail("El link venció o ya se usó. Pedí uno nuevo.");
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error)
      return fail(friendly(error) || "No se pudo cambiar la contraseña.");
    return ok(true);
  },
  async saveRow(table, row) {
    if (!TABLES.includes(table)) return fail("No se pudo guardar.");
    const { id, creado_en: _c, ...clean } = row;
    // Cambio: update del registro existente. Alta: insert (la base pone id y fechas).
    return id
      ? run(supabase.from(table).update(clean).eq("id", id).select().single())
      : run(supabase.from(table).insert(clean).select().single());
  },
  async deleteRow(table, id) {
    if (!TABLES.includes(table)) return fail("No se pudo borrar.");
    return run(supabase.from(table).delete().eq("id", id));
  },
  async sellProduct({ producto_id, cantidad, metodo }) {
    return rpc("vender_producto", {
      p_producto_id: producto_id,
      p_cantidad: Math.round(Number(cantidad)),
      p_metodo: metodo,
    });
  },
  async createBooking(b) {
    const { id: _i, codigo: _c, creado_en: _t, ...row } = b;
    return run(supabase.from("turnos").insert(row).select().single());
  },
  async updateBooking(id, patch) {
    return run(
      supabase.from("turnos").update(patch).eq("id", id).select().single(),
    );
  },
  async saveService(sv) {
    return run(supabase.from("servicios").upsert(sv).select().single());
  },
  async saveBarber(br) {
    return run(supabase.from("barberos").upsert(br).select().single());
  },
  async createBlock(k) {
    const { id: _i, ...row } = k;
    return run(supabase.from("bloqueos").insert(row).select().single());
  },
  async uploadPhoto(file, folder) {
    if (!["barberos", "productos"].includes(folder))
      return fail("No se pudo subir la foto.");
    let blob;
    try {
      blob = await toWebp(file);
    } catch (e) {
      return fail(e.message || "No se pudo subir la foto.");
    }
    const path = `${folder}/${crypto.randomUUID().replace(/-/g, "")}.webp`;
    const { error } = await supabase.storage
      .from("fotos")
      .upload(path, blob, {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: false,
      });
    if (error) return fail("No se pudo subir la foto. Probá de nuevo.");
    return ok(supabase.storage.from("fotos").getPublicUrl(path).data.publicUrl);
  },
  async deleteBooking(id) {
    return run(supabase.from("turnos").delete().eq("id", id));
  },
  async deleteBlock(id) {
    return run(supabase.from("bloqueos").delete().eq("id", id));
  },
  async saveConfig(cfg) {
    const { actualizado_en: _a, ...row } = cfg;
    return run(
      supabase.from("configuracion").update(row).eq("id", 1).select().single(),
    );
  },
  async saveFicha(telefono, notas) {
    return run(
      supabase
        .from("clientes")
        .upsert({ telefono, notas: cleanText(notas, LIMITS.long) }),
    );
  },
  async completePast() {
    return run(supabase.rpc("completar_turnos_pasados"));
  },
  async updateWaitlist(id, estado) {
    return run(supabase.from("lista_espera").update({ estado }).eq("id", id));
  },
  subscribe(onChange) {
    const ch = supabase
      .channel("agenda")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "turnos" },
        onChange,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bloqueos" },
        onChange,
      )
      .subscribe();
    return () => supabase.removeChannel(ch);
  },
  resetDemo() {},
};

export const api = isSupabaseEnabled ? cloud : demo;
export { DEMO_STAFF };
