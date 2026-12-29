import { useEffect, useMemo, useState } from "react";
import { Phone } from "lucide-react";
import {
  endTime,
  formatARS,
  overlapsAny,
  PAY_METHODS,
  slotsFor,
} from "../../lib/booking.js";
import { candidatesForGap } from "../../lib/crm.js";
import { messages, waLink } from "../../lib/links.js";
import {
  fmtDay,
  fmtDayLong,
  fmtDuration,
  isValidTime,
  nowMinutes,
  toHHMM,
  toMin,
} from "../../lib/time.js";
import {
  cleanText,
  formatPhone,
  isValidName,
  LIMITS,
  normalizePhoneAR,
} from "../../lib/validate.js";
import { Avatar, ErrorNote, Sheet, StatusPill, WhatsAppIcon } from "../ui.jsx";
import { useStaff } from "./context.js";

/* ------------------------------------------------------------------ */
export function BookingSheet({ booking: b, onClose }) {
  const s = useStaff();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const client = b && s.clients.find((c) => c.telefono === b.cliente_telefono);
  useEffect(() => {
    setConfirmCancel(false);
  }, [b?.id]);

  if (!b) return null;
  const set = async (patch, msg) => {
    const r = await s.act.updateBooking(b.id, patch, msg);
    if (r.ok) onClose();
  };
  const wa = waLink(
    b.cliente_telefono,
    `Hola ${b.cliente_nombre.split(" ")[0]}! `,
  );
  const open = ["confirmado", "en_silla"].includes(b.estado);
  // Cuando termina el horario, el turno queda atendido y cobrado solo. Lo único manual: "No vino".
  const canNoShow = open || b.estado === "completado";
  // Con seña pagada no se borra: se cancela, y la seña se le devuelve sola al cliente
  const canDelete = s.isAdmin && !(open && b.sena_estado === "pagada");
  const pay =
    b.pago_metodo === "abono"
      ? "con su abono"
      : PAY_METHODS.find((m) => m.id === b.pago_metodo)?.label.toLowerCase();

  return (
    <Sheet open onClose={onClose} title={b.cliente_nombre}>
      <div className="space-y-5">
        {/* El servicio */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-ink2">{fmtDayLong(b.fecha)}</p>
            <p className="num text-[44px] font-bold leading-none">
              {b.hora_inicio}
            </p>
            <p className="mt-1 font-semibold">
              {b.servicio_nombre}, {formatARS(b.precio)}
            </p>
            <p className="text-[15px] text-ink2">
              Con {s.pro(b.barbero_id)?.nombre.split(" ")[0] || "—"}
            </p>
          </div>
          <StatusPill estado={b.estado} />
        </div>
        {b.notas && (
          <p className="rounded-ctl bg-sunk px-3 py-2 text-[15px]">{b.notas}</p>
        )}

        {/* El cliente */}
        <div className="flex items-center justify-between gap-3 border-y border-line py-3">
          <p className="min-w-0 text-[15px] text-ink2">
            {client?.visitas
              ? `${client.visitas} ${client.visitas === 1 ? "visita" : "visitas"}`
              : "Primera vez"}
            {client?.faltas ? `, faltó ${client.faltas}` : ""}
          </p>
          {b.cliente_telefono && (
            <div className="flex shrink-0 gap-2">
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm !w-10 !p-0"
                  aria-label="Escribir por WhatsApp"
                >
                  <WhatsAppIcon className="h-4 w-4" />
                </a>
              )}
              <a
                href={`tel:+${b.cliente_telefono}`}
                className="btn btn-ghost btn-sm !w-10 !p-0"
                aria-label="Llamar"
              >
                <Phone className="h-4 w-4" />
              </a>
            </div>
          )}
        </div>

        {b.sena_monto > 0 && b.sena_estado && (
          <p className="text-[15px] text-ink2">
            Seña de {formatARS(b.sena_monto)}:{" "}
            {
              {
                pendiente: "esperando el pago",
                pagada: "pagada con Mercado Pago",
                vencida: "no la pagó, el horario se liberó",
                devolver: "se le está devolviendo",
                devuelta: "devuelta",
              }[b.sena_estado]
            }
            .
          </p>
        )}
        {b.estado === "completado" && (
          <p className="text-ink2">
            Cobrado {formatARS(b.cobrado ?? b.precio)}
            {b.propina ? ` más ${formatARS(b.propina)} de propina` : ""}
            {pay ? `, ${pay}` : ""}.
          </p>
        )}

        {/* Acciones */}
        {!confirmCancel && (canNoShow || s.isAdmin) && (
          <div
            className={`grid gap-2 ${canNoShow && (open || s.isAdmin) ? "grid-cols-2" : ""}`}
          >
            {canNoShow && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  set(
                    {
                      estado: "no_asistio",
                      cobrado: null,
                      propina: 0,
                      pago_metodo: null,
                    },
                    "Marcado como que no vino.",
                  )
                }
              >
                No vino
              </button>
            )}
            {(s.isAdmin || open) && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setConfirmCancel(true)}
              >
                {canDelete ? "Borrar turno" : "Cancelar turno"}
              </button>
            )}
          </div>
        )}
        {confirmCancel && (
          <div className="rounded-ctl bg-signalSoft p-3">
            <p className="font-semibold text-signal">
              {canDelete
                ? "¿Borrar el turno? Desaparece de la agenda y de la Caja, y el horario queda libre."
                : b.sena_estado === "pagada"
                  ? "¿Cancelar el turno? El horario queda libre y la seña se le devuelve sola al cliente."
                  : "¿Cancelar el turno? El horario queda libre."}
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={async () => {
                  const r = canDelete
                    ? await s.act.deleteBooking(b.id)
                    : await s.act.updateBooking(
                        b.id,
                        { estado: "cancelado" },
                        "Turno cancelado.",
                      );
                  if (r.ok) onClose();
                }}
              >
                {canDelete ? "Sí, borrar" : "Sí, cancelar"}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmCancel(false)}
              >
                No
              </button>
            </div>
          </div>
        )}
        {["no_asistio", "cancelado"].includes(b.estado) && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => set({ estado: "confirmado" }, "Turno reactivado.")}
          >
            {b.estado === "no_asistio" ? "Sí vino" : "Reactivar turno"}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/** Llenar un hueco: lista de espera + clientes a los que "ya les toca". */
export function FillGapSheet({ gap, pro, date, onClose }) {
  const s = useStaff();
  if (!gap || !pro) return null;
  const waiting = (s.waitlist || []).filter(
    (w) =>
      w.estado === "pendiente" &&
      w.fecha === date &&
      (!w.barbero_id || w.barbero_id === pro.id),
  );
  const candidates = candidatesForGap(s.clients, {
    barberId: pro.id,
    minutos: gap.minutos,
    services: s.services,
  });
  const offer = (c) =>
    waLink(
      c.telefono || c.cliente_telefono,
      messages.offerGap(
        { nombre: c.nombre || c.cliente_nombre },
        gap,
        date,
        s.config,
      ),
    );

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Libre ${gap.desde} a ${gap.hasta}`}
      footer={
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={() => {
            onClose();
            s.openNew({ barbero_id: pro.id, fecha: date, hora: gap.desde });
          }}
        >
          Cargar un turno a las {gap.desde}
        </button>
      }
    >
      <p className="text-ink2">
        {fmtDuration(gap.minutos)} sin trabajo. Ofrecéselo a alguien: el mensaje
        sale armado.
      </p>
      {waiting.length > 0 && (
        <>
          <h3 className="mb-2 mt-5 text-[19px]">Pidieron aviso</h3>
          <ul className="divide-y divide-line">
            {waiting.map((w) => (
              <CandidateRow
                key={w.id}
                name={w.cliente_nombre}
                detail={`Lista de espera, ${s.service(w.servicio_id)?.nombre || "cualquier servicio"}`}
                href={offer(w)}
                onSent={() => s.act.updateWaitlist(w.id, "avisado")}
              />
            ))}
          </ul>
        </>
      )}
      <h3 className="mb-2 mt-5 text-[19px]">Les toca volver</h3>
      {candidates.length ? (
        <ul className="divide-y divide-line">
          {candidates.map((c) => (
            <CandidateRow
              key={c.telefono}
              name={c.nombre}
              detail={`Hace ${c.diasSinVenir} días, suele venir cada ${c.cada || 30}`}
              href={offer(c)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-ink3">
          Nadie atrasado por ahora. Cuantos más turnos cargues, mejores
          sugerencias.
        </p>
      )}
    </Sheet>
  );
}

function CandidateRow({ name, detail, href, onSent }) {
  const [sent, setSent] = useState(false);
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{name}</p>
        <p className="truncate text-[14px] text-ink3">{detail}</p>
      </div>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            setSent(true);
            onSent?.();
          }}
          className={`btn btn-sm ${sent ? "btn-ghost" : "btn-free"}`}
        >
          <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
          {sent ? "Enviado" : "Ofrecer"}
        </a>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ */
export function BlockSheet({ open, pro, date, onClose }) {
  const s = useStaff();
  const [desde, setDesde] = useState("13:00");
  const [hasta, setHasta] = useState("14:00");
  const [motivo, setMotivo] = useState("");
  const [err, setErr] = useState("");
  if (!open || !pro) return null;
  const save = async () => {
    if (!isValidTime(desde) || !isValidTime(hasta) || desde >= hasta)
      return setErr("El horario de fin tiene que ser después del inicio.");
    const r = await s.act.createBlock({
      barbero_id: pro.id,
      fecha: date,
      hora_inicio: desde,
      hora_fin: hasta,
      motivo: cleanText(motivo) || "No disponible",
    });
    if (r.ok) onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Bloquear horario"
      footer={
        <button type="button" className="btn btn-primary w-full" onClick={save}>
          Bloquear
        </button>
      }
    >
      <p className="mb-4 text-ink2">
        {pro.nombre.split(" ")[0]}, {fmtDayLong(date).toLowerCase()}. Nadie
        podrá reservar en esa franja.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="bk-d">
            Desde
          </label>
          <input
            id="bk-d"
            type="time"
            className="field num !text-[20px]"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="bk-h">
            Hasta
          </label>
          <input
            id="bk-h"
            type="time"
            className="field num !text-[20px]"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </div>
      </div>
      <label className="label mt-4" htmlFor="bk-m">
        Motivo (solo lo ve el equipo)
      </label>
      <input
        id="bk-m"
        className="field"
        maxLength={LIMITS.short}
        placeholder="Almuerzo, trámite…"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
      />
      <div className="mt-3">
        <ErrorNote>{err}</ErrorNote>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/** Turno nuevo desde el local: "ya mismo" para quien entra sin turno, o con día y hora. */
export function NewBookingSheet({ preset, onClose }) {
  const s = useStaff();
  const open = Boolean(preset);
  const activePros = s.barbers.filter((b) => b.activo);
  const activeServices = s.services.filter((x) => x.activo);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [proId, setProId] = useState("");
  const [fecha, setFecha] = useState(s.today);
  const [hora, setHora] = useState("");
  const [origen, setOrigen] = useState("mostrador");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!preset) return;
    setNombre(preset.nombre || "");
    setTelefono(preset.telefono ? formatPhone(preset.telefono) : "");
    setServiceId(activeServices[0]?.id || "");
    setProId(preset.barbero_id || s.user.barbero_id || activePros[0]?.id || "");
    setFecha(preset.fecha || s.today);
    setHora(preset.hora || "");
    setOrigen("mostrador");
    setErr("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  const service = s.service(serviceId);
  const pro = s.pro(proId);
  const slots = useMemo(
    () =>
      service && pro
        ? slotsFor({
            barber: pro,
            dateISO: fecha,
            duration: service.duracion_min,
            busy: s.busy,
            config: { ...s.config, antelacion_min_horas: 0 },
            now: s.now,
          })
        : [],
    [service, pro, fecha, s.busy, s.config, s.now],
  );
  // "Ya mismo": el horario en curso redondeado, si está libre
  const rightNow = useMemo(() => {
    if (!service || !pro || fecha !== s.today) return null;
    const step = 5;
    const t = toHHMM(Math.ceil(nowMinutes(s.now) / step) * step);
    const free = !overlapsAny(s.busy, {
      barbero_id: pro.id,
      fecha,
      desde: t,
      hasta: endTime(t, service.duracion_min),
    });
    return free ? t : null;
  }, [service, pro, fecha, s.today, s.busy, s.now]);

  // "Ya mismo" queda elegido si se pidió así y el horario está libre
  useEffect(() => {
    if (preset?.ahora && rightNow) setHora((h) => h || rightNow);
  }, [preset, rightNow]);

  const matches = useMemo(() => {
    const q = nombre.trim().toLowerCase();
    if (q.length < 2) return [];
    return s.clients
      .filter(
        (c) =>
          c.nombre.toLowerCase().includes(q) &&
          c.telefono !== normalizePhoneAR(telefono),
      )
      .slice(0, 4);
  }, [nombre, telefono, s.clients]);

  if (!open) return null;

  const save = async () => {
    setErr("");
    const name = cleanText(nombre, LIMITS.name);
    const phone = normalizePhoneAR(telefono);
    if (!isValidName(name)) return setErr("Falta el nombre del cliente.");
    if (telefono.trim() && !phone)
      return setErr(
        "El WhatsApp no parece válido. Dejalo vacío si no lo tenés.",
      );
    if (!service || !pro) return setErr(`Elegí servicio y ${s.words.pro}.`);
    if (!isValidTime(hora)) return setErr("Elegí un horario.");
    const fin = endTime(hora, service.duracion_min);
    if (toMin(fin) > 24 * 60)
      return setErr("El turno termina después de medianoche.");
    if (
      overlapsAny(s.busy, {
        barbero_id: pro.id,
        fecha,
        desde: hora,
        hasta: fin,
      })
    )
      return setErr("Se superpone con otro turno o bloqueo.");
    setSaving(true);
    const r = await s.act.createBooking({
      cliente_nombre: name,
      cliente_telefono: phone || "",
      barbero_id: pro.id,
      servicio_id: service.id,
      servicio_nombre: service.nombre,
      fecha,
      hora_inicio: hora,
      hora_fin: fin,
      duracion_min: service.duracion_min,
      precio: service.precio,
      estado: "confirmado",
      notas: "",
      origen,
      cobrado: null,
      propina: 0,
      pago_metodo: null,
      recordado_en: null,
    });
    setSaving(false);
    if (r.ok) {
      onClose();
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Nuevo turno"
      footer={
        <button
          type="button"
          className="btn btn-primary w-full !min-h-14 text-[17px]"
          onClick={save}
          disabled={saving}
        >
          {hora
            ? `Guardar ${fmtDay(fecha, s.today).toLowerCase()} ${hora}`
            : "Guardar turno"}
        </button>
      }
    >
      <div className="space-y-5">
        <div className="relative">
          <label className="label" htmlFor="nb-n">
            Cliente
          </label>
          <input
            id="nb-n"
            data-autofocus
            className="field"
            autoComplete="off"
            maxLength={LIMITS.name}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
          {matches.length > 0 && (
            <ul className="mt-1 overflow-hidden rounded-ctl border border-line">
              {matches.map((c) => (
                <li key={c.telefono}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-sunk"
                    onClick={() => {
                      setNombre(c.nombre);
                      setTelefono(formatPhone(c.telefono));
                      if (
                        c.servicioFavorito &&
                        s.service(c.servicioFavorito)?.activo
                      )
                        setServiceId(c.servicioFavorito);
                    }}
                  >
                    <span className="font-semibold">{c.nombre}</span>
                    <span className="num text-[16px] text-ink3">
                      {formatPhone(c.telefono)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <label className="label" htmlFor="nb-t">
            WhatsApp (opcional)
          </label>
          <input
            id="nb-t"
            className="field num !text-[20px]"
            type="tel"
            inputMode="tel"
            maxLength={LIMITS.phone}
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="nb-s">
            Servicio
          </label>
          <select
            id="nb-s"
            className="field"
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
          >
            {activeServices.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}, {fmtDuration(x.duracion_min)}
              </option>
            ))}
          </select>
        </div>
        {!s.user.barbero_id || s.isAdmin ? (
          <div>
            <p className="label">{s.words.Pro}</p>
            <div className="scroll-row">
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
          </div>
        ) : null}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="label !mb-0">Cuándo</p>
            <input
              type="date"
              aria-label="Fecha"
              className="field !min-h-10 !w-auto !py-1.5"
              value={fecha}
              onChange={(e) => e.target.value && setFecha(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {rightNow && (
              <button
                type="button"
                aria-pressed={hora === rightNow}
                onClick={() => setHora(rightNow)}
                className="chip col-span-2 justify-center !border-accent !border-2"
              >
                Ya mismo
              </button>
            )}
            {slots.slice(0, rightNow ? 14 : 16).map((x) => (
              <button
                key={x.hora}
                type="button"
                aria-pressed={hora === x.hora}
                onClick={() => setHora(x.hora)}
                className="chip num justify-center !text-[18px]"
              >
                {x.hora}
              </button>
            ))}
          </div>
          {!slots.length && !rightNow && (
            <p className="text-[15px] text-ink3">
              Sin horarios libres ese día. Podés poner una hora a mano.
            </p>
          )}
          <label className="label mt-3" htmlFor="nb-h">
            Otra hora
          </label>
          <input
            id="nb-h"
            type="time"
            className="field num !w-40 !text-[20px]"
            value={hora}
            onChange={(e) => setHora(e.target.value)}
          />
        </div>
        <div>
          <p className="label">Cómo llegó</p>
          <div className="flex gap-2">
            {[
              ["mostrador", "En el local"],
              ["whatsapp", "WhatsApp"],
              ["telefono", "Llamada"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="chip"
                aria-pressed={origen === id}
                onClick={() => setOrigen(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <ErrorNote>{err}</ErrorNote>
      </div>
    </Sheet>
  );
}
