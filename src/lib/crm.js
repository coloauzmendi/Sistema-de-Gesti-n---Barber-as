import { addDaysISO, diffDays, todayISO } from "./time.js";

/**
 * Arma la cartera de clientes a partir del historial de turnos.
 * La clave es el teléfono normalizado: no hace falta que el cliente cree cuenta.
 */
export function buildClients(bookings, fichas = {}, today = todayISO()) {
  const map = new Map();
  for (const b of bookings) {
    const key = b.cliente_telefono;
    if (!key) continue;
    const c =
      map.get(key) ||
      {
        telefono: key,
        nombre: b.cliente_nombre,
        visitas: [],
        gastado: 0,
        faltas: 0,
        proximo: null,
        servicios: {},
        barberos: {},
      };
    if (b.estado === "completado") {
      c.visitas.push(b.fecha);
      c.gastado += Number(b.cobrado ?? b.precio) || 0;
      c.servicios[b.servicio_id] = (c.servicios[b.servicio_id] || 0) + 1;
      c.barberos[b.barbero_id] = (c.barberos[b.barbero_id] || 0) + 1;
      c.nombre = b.cliente_nombre;
    }
    if (b.estado === "no_asistio") c.faltas += 1;
    if (b.estado === "confirmado" && b.fecha >= today) {
      if (!c.proximo || b.fecha < c.proximo) c.proximo = b.fecha;
    }
    map.set(key, c);
  }

  return [...map.values()].map((c) => {
    const visitas = [...new Set(c.visitas)].sort();
    const ultima = visitas.at(-1) || null;
    let cada = null;
    if (visitas.length >= 2) {
      const gaps = visitas.slice(1).map((d, i) => diffDays(visitas[i], d)).filter((g) => g > 0);
      if (gaps.length) {
        gaps.sort((a, b) => a - b);
        cada = gaps[Math.floor(gaps.length / 2)]; // mediana: no la arruina una ausencia larga
      }
    }
    const ritmo = cada ?? 30;
    const dias = ultima ? diffDays(ultima, today) : null;
    const top = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return {
      ...c,
      visitas: visitas.length,
      ultima,
      cada,
      diasSinVenir: dias,
      leToca: ultima ? addDaysISO(ultima, ritmo) : null,
      // "Para recuperar": ya pasó su ritmo habitual + 25 % y no tiene turno sacado
      atrasado: Boolean(ultima && !c.proximo && dias > Math.max(14, Math.round(ritmo * 1.25))),
      servicioFavorito: top(c.servicios),
      barberoFavorito: top(c.barberos),
      ficha: fichas[c.telefono] || null,
    };
  });
}

/** Clientes ordenados por cuánto encajan en un hueco libre. */
export function candidatesForGap(clients, { barberId, minutos, services }) {
  const dur = (id) => services.find((s) => s.id === id)?.duracion_min || 30;
  return clients
    .filter(
      (c) =>
        !c.proximo &&
        c.visitas > 0 &&
        c.telefono &&
        // no molestar a quien vino hace poco
        c.diasSinVenir >= Math.max(7, Math.round((c.cada || 30) * 0.6)) &&
        dur(c.servicioFavorito) <= minutos,
    )
    .map((c) => ({
      ...c,
      score:
        (c.atrasado ? 3 : 0) +
        (c.barberoFavorito === barberId ? 2 : 0) +
        (c.leToca && c.diasSinVenir >= (c.cada || 30) * 0.8 ? 1 : 0) -
        c.faltas,
    }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || b.diasSinVenir - a.diasSinVenir)
    .slice(0, 6);
}

/** Visitas que faltan para el próximo beneficio de fidelidad (0 = desactivado). */
export function loyaltyStatus(visitas, cadaN) {
  const n = Number(cadaN) || 0;
  if (!n) return null;
  const hechas = visitas % n;
  return { hechas, faltan: n - hechas, total: n, premio: hechas === 0 && visitas > 0 };
}
