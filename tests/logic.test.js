import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBusy, canClientCancel, firstAvailable, gapsFor, keptDeposit, overlapsAny, skipsDeposit, slotsFor, slotsForAny } from "../src/lib/booking.js";
import { buildClients, candidatesForGap, loyaltyStatus } from "../src/lib/crm.js";
import { addDaysISO, businessToUtc, isValidISODate, todayISO, weekday } from "../src/lib/time.js";
import { cleanText, isValidName, normalizeCode, normalizePhoneAR, randomCode } from "../src/lib/validate.js";
import { exportCsv, safeReviewLink } from "../src/lib/links.js";

const config = { intervalo_minutos: 30, antelacion_min_horas: 0, dias_max_reserva: 30, cancelacion_min_horas: 2 };
const allDays = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { activo: true, manana: ["09:00", "13:00"], tarde: ["16:00", "20:00"] }]));
const pro = { id: "p1", activo: true, horarios: allDays };
// "Ahora" fijo: mañana a las 00:05 hora del negocio, para que todo el día esté disponible
const day = addDaysISO(todayISO(), 1);
const now = businessToUtc(day, "00:05");

test("teléfonos argentinos se normalizan a formato WhatsApp", () => {
  assert.equal(normalizePhoneAR("341 555-1234"), "5493415551234");
  assert.equal(normalizePhoneAR("0341 15 555-1234"), "5493415551234");
  assert.equal(normalizePhoneAR("+54 9 11 2345-6789"), "5491123456789");
  assert.equal(normalizePhoneAR("5493415551234"), "5493415551234");
  assert.equal(normalizePhoneAR("1234"), "");
  assert.equal(normalizePhoneAR("<script>"), "");
});

test("texto: saca caracteres de control y recorta", () => {
  assert.equal(cleanText("  Juan\u0000  Pérez \n"), "Juan Pérez");
  assert.equal(cleanText("x".repeat(500), 60).length, 60);
  assert.equal(isValidName("Jo"), true);
  assert.equal(isValidName("12"), false);
});

test("códigos: 6 caracteres sin ambiguos y difíciles de adivinar", () => {
  const set = new Set(Array.from({ length: 2000 }, () => randomCode()));
  assert.ok(set.size > 1990);
  for (const c of set) assert.match(c, /^[2-9A-HJ-NP-Z]{6}$/);
  assert.equal(normalizeCode(" ab-c 12 "), "ABC12");
});

test("fechas inválidas se rechazan", () => {
  assert.equal(isValidISODate("2026-02-30"), false);
  assert.equal(isValidISODate("2026-02-28"), true);
});

test("horarios libres respetan turno partido y duración", () => {
  const slots = slotsFor({ barber: pro, dateISO: day, duration: 60, busy: [], config, now });
  assert.equal(slots[0].hora, "09:00");
  assert.equal(slots.at(-1).hora, "19:00");
  assert.ok(!slots.some((s) => s.hora === "12:30")); // terminaría 13:30, fuera del turno
  assert.ok(!slots.some((s) => s.hora === "14:00"));
});

test("un turno tomado y un bloqueo quitan horarios", () => {
  const busy = buildBusy(
    [{ id: "t1", barbero_id: "p1", fecha: day, hora_inicio: "10:00", hora_fin: "10:30", estado: "confirmado" }],
    [{ id: "k1", barbero_id: "p1", fecha: day, hora_inicio: "17:00", hora_fin: "18:00" }],
  );
  const hours = slotsFor({ barber: pro, dateISO: day, duration: 30, busy, config, now }).map((s) => s.hora);
  assert.ok(!hours.includes("10:00"));
  assert.ok(hours.includes("10:30"));
  assert.ok(!hours.includes("17:00") && !hours.includes("17:30"));
  assert.ok(overlapsAny(busy, { barbero_id: "p1", fecha: day, desde: "09:45", hasta: "10:15" }));
  assert.ok(!overlapsAny(busy, { barbero_id: "p1", fecha: day, desde: "10:30", hasta: "11:00" }));
});

test("turnos cancelados no ocupan lugar", () => {
  const busy = buildBusy([{ id: "t", barbero_id: "p1", fecha: day, hora_inicio: "09:00", hora_fin: "09:30", estado: "cancelado" }], []);
  assert.equal(slotsFor({ barber: pro, dateISO: day, duration: 30, busy, config, now })[0].hora, "09:00");
});

test("día cerrado del local no ofrece nada", () => {
  const busy = buildBusy([], [{ id: "x", barbero_id: null, fecha: day, hora_inicio: null, hora_fin: null }]);
  assert.equal(slotsFor({ barber: pro, dateISO: day, duration: 30, busy, config, now }).length, 0);
});

test("no se puede reservar en el pasado ni más allá del límite", () => {
  assert.equal(slotsFor({ barber: pro, dateISO: addDaysISO(day, -3), duration: 30, busy: [], config, now }).length, 0);
  assert.equal(slotsFor({ barber: pro, dateISO: addDaysISO(day, 40), duration: 30, busy: [], config, now }).length, 0);
});

test("'cualquiera' reparte al que tiene menos turnos", () => {
  const p2 = { ...pro, id: "p2" };
  const busy = buildBusy([{ id: "a", barbero_id: "p1", fecha: day, hora_inicio: "16:00", hora_fin: "16:30", estado: "confirmado" }], []);
  const s = slotsForAny({ barbers: [pro, p2], dateISO: day, duration: 30, busy, config, now });
  assert.equal(s.find((x) => x.hora === "09:00").barbero_id, "p2");
  assert.ok(firstAvailable({ barbers: [pro], duration: 30, busy: [], config, now }));
});

test("huecos del día", () => {
  const busy = buildBusy([{ id: "a", barbero_id: "p1", fecha: day, hora_inicio: "10:00", hora_fin: "12:00", estado: "confirmado" }], []);
  const gaps = gapsFor({ barber: pro, dateISO: day, busy, now });
  assert.deepEqual(gaps[0], { desde: "09:00", hasta: "10:00", minutos: 60 });
  assert.deepEqual(gaps[1], { desde: "12:00", hasta: "13:00", minutos: 60 });
});

test("cancelación respeta el plazo", () => {
  const b = { estado: "confirmado", fecha: day, hora_inicio: "01:00" };
  assert.equal(canClientCancel(b, config, now.getTime()), false); // falta menos de 2 h
  assert.equal(canClientCancel({ ...b, hora_inicio: "18:00" }, config, now.getTime()), true);
  assert.equal(canClientCancel({ ...b, hora_inicio: "18:00", estado: "completado" }, config, now.getTime()), false);
});

test("seña: si no vino queda para el local; en cualquier otro caso no", () => {
  const b = { estado: "no_asistio", sena_estado: "pagada", sena_monto: 8000 };
  assert.equal(keptDeposit(b), 8000);
  assert.equal(keptDeposit({ ...b, estado: "completado" }), 0); // ya está dentro de lo cobrado
  assert.equal(keptDeposit({ ...b, estado: "cancelado", sena_estado: "devuelta" }), 0);
  assert.equal(keptDeposit({ estado: "no_asistio" }), 0);
});

test("seña: no se saltea cambiando de servicio", () => {
  const cfg = { pagos_online: true };
  const color = { id: "color", precio: 40000, sena: 8000 };
  const sinSena = { servicio_id: "corte", sena_estado: null, sena_monto: 0 };
  assert.equal(skipsDeposit(sinSena, color, cfg), true);
  assert.equal(skipsDeposit(sinSena, color, { pagos_online: false }), false);
  assert.equal(skipsDeposit(sinSena, { id: "barba", precio: 6000, sena: 0 }, cfg), false);
  assert.equal(skipsDeposit({ ...sinSena, servicio_id: "color" }, color, cfg), false); // solo cambia el horario
  assert.equal(skipsDeposit({ servicio_id: "x", sena_estado: "pagada", sena_monto: 8000 }, color, cfg), false);
  assert.equal(skipsDeposit({ servicio_id: "x", sena_estado: "pagada", sena_monto: 5000 }, color, cfg), true);
  assert.equal(skipsDeposit({ servicio_id: "x", sena_estado: "devuelta", sena_monto: 8000 }, color, cfg), true);
});

test("CRM: ritmo de visitas y clientes para recuperar", () => {
  const today = todayISO();
  const visit = (d, tel = "5493415550001") => ({
    cliente_telefono: tel,
    cliente_nombre: "Ana",
    estado: "completado",
    fecha: addDaysISO(today, -d),
    precio: 1000,
    servicio_id: "s",
    barbero_id: "p1",
  });
  const [c] = buildClients([visit(80), visit(60), visit(40)], {}, today);
  assert.equal(c.visitas, 3);
  assert.equal(c.cada, 20);
  assert.equal(c.atrasado, true);
  const cand = candidatesForGap([c], { barberId: "p1", minutos: 30, services: [{ id: "s", duracion_min: 30 }] });
  assert.equal(cand.length, 1);
  assert.deepEqual(loyaltyStatus(10, 10), { hechas: 0, faltan: 10, total: 10, premio: true });
  assert.equal(loyaltyStatus(3, 0), null);
});

test("CSV neutraliza fórmulas", () => {
  let captured = "";
  globalThis.URL.createObjectURL = () => "blob:x";
  globalThis.URL.revokeObjectURL = () => {};
  globalThis.document = { createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} } };
  const RealBlob = globalThis.Blob;
  globalThis.Blob = class {
    constructor(parts) {
      captured = parts.join("");
    }
  };
  exportCsv([["=HYPERLINK(\"x\")", "+1", "normal"]], "x.csv");
  globalThis.Blob = RealBlob;
  assert.ok(captured.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(captured.includes(`"'+1"`));
});

test("weekday usa la fecha, no el reloj local", () => {
  assert.equal(weekday("2026-12-28"), 1);
});

test("link de reseñas: solo https y solo Google", () => {
  assert.equal(safeReviewLink("https://g.page/r/abc123/review"), "https://g.page/r/abc123/review");
  assert.equal(safeReviewLink("https://maps.app.goo.gl/XyZ"), "https://maps.app.goo.gl/XyZ");
  assert.equal(safeReviewLink("http://g.page/r/abc/review"), null);
  assert.equal(safeReviewLink("https://g.page.evil.com/review"), null);
  assert.equal(safeReviewLink("https://user:pass@g.page/r/x"), null);
  assert.equal(safeReviewLink("javascript:alert(1)"), null);
});

test("cumpleaños: solo MM-DD con día real", async () => {
  const { cleanBirthday } = await import("../src/lib/validate.js");
  assert.equal(cleanBirthday("03-14"), "03-14");
  assert.equal(cleanBirthday("02-29"), "02-29");
  assert.equal(cleanBirthday("02-30"), "");
  assert.equal(cleanBirthday("13-01"), "");
  assert.equal(cleanBirthday("1-1"), "");
  assert.equal(cleanBirthday("03-14'; drop table x"), "");
});
