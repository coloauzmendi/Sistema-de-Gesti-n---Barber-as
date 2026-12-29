import { useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Landmark,
  MapPin,
  Sparkles,
} from "lucide-react";
import { api } from "../lib/dataService.js";
import {
  firstAvailable,
  formatARS,
  isDayClosed,
  slotsFor,
  slotsForAny,
  vocab,
  windowsFor,
} from "../lib/booking.js";
import {
  downloadIcs,
  googleCalendarUrl,
  mapsUrl,
  messages,
  waLink,
} from "../lib/links.js";
import {
  addDaysISO,
  DAY_SHORT,
  fmtDay,
  fmtDayLong,
  fmtDuration,
  MONTH_SHORT,
  parseISO,
  todayISO,
} from "../lib/time.js";
import {
  cleanBirthday,
  formatPhone,
  isFullName,
  isValidName,
  LIMITS,
  normalizePhoneAR,
} from "../lib/validate.js";
import { Avatar, ErrorNote, Sheet, WhatsAppIcon } from "./ui.jsx";
import { CATEGORY_PHOTO } from "./site/photos.js";

export const REMEMBER_KEY = "agenda_cliente";
export const MINE_KEY = "mis_turnos";

/** Turnos reservados desde este celular: [{ codigo, telefono }], los últimos 10. */
export function myBookings() {
  try {
    const v = JSON.parse(localStorage.getItem(MINE_KEY) || "[]");
    return Array.isArray(v)
      ? v
          .filter(
            (x) =>
              x &&
              typeof x.codigo === "string" &&
              typeof x.telefono === "string",
          )
          .slice(0, 10)
      : [];
  } catch {
    return [];
  }
}
function saveMyBooking(codigo, telefono) {
  if (!codigo || !telefono) return;
  const list = [
    { codigo, telefono },
    ...myBookings().filter((x) => x.codigo !== codigo),
  ].slice(0, 10);
  localStorage.setItem(MINE_KEY, JSON.stringify(list));
}

export function readRemembered() {
  try {
    const v = JSON.parse(localStorage.getItem(REMEMBER_KEY) || "null");
    return v && typeof v.nombre === "string" ? v : null;
  } catch {
    return null;
  }
}

const STEPS = [
  { id: "servicio", title: "¿Qué te hacés?" },
  { id: "barbero", title: "¿Con quién?" },
  { id: "horario", title: "¿Cuándo?" },
  { id: "datos", title: "Tus datos" },
  { id: "pago", title: "Pago y confirmación" },
];

const first = (name) => String(name || "").split(" ")[0];

/** Entrada escalonada: cada opción llega desde abajo un poco después de la anterior. */
const STAGGER_MS = 180;
const arrive = (i, step = STAGGER_MS) => ({
  animationDelay: `${Math.min(i, 12) * step}ms`,
});

/**
 * Asistente para sacar (o cambiar) un turno, paso a paso, en una hoja que ocupa la pantalla del celular.
 * `start` define desde dónde arranca: { serviceId?, barberId?, date?, slot?, step? }.
 * `reschedule` = { codigo, telefono, servicio_id, barbero_id, fecha } para cambiar un turno existente.
 */
export default function BookingWizard({
  open,
  onClose,
  data,
  start,
  reschedule,
  refresh,
  onBooked,
}) {
  if (!open) return null;
  return (
    <Wizard
      key={JSON.stringify(start || {}) + (reschedule?.codigo || "")}
      {...{ onClose, data, start, reschedule, refresh, onBooked }}
    />
  );
}

function Wizard({ onClose, data, start = {}, reschedule, refresh, onBooked }) {
  const { config, services, barbers, busy } = data;
  const words = vocab(config);
  const today = todayISO();
  const remembered = useMemo(readRemembered, []);

  const steps = reschedule ? STEPS.filter((s) => s.id === "horario") : STEPS;
  const [step, setStep] = useState(
    reschedule ? 0 : Math.min(start.step || 0, steps.length - 1),
  );
  const [serviceId, setServiceId] = useState(
    reschedule?.servicio_id || start.serviceId || "",
  );
  const [barberId, setBarberId] = useState(
    reschedule?.barbero_id ||
      start.barberId ||
      (remembered?.barbero_id &&
      barbers.some((b) => b.id === remembered.barbero_id)
        ? remembered.barbero_id
        : "any"),
  );
  const [date, setDate] = useState(
    start.date ||
      (reschedule && reschedule.fecha > today ? reschedule.fecha : today),
  );
  const [slot, setSlot] = useState(start.slot || null);
  const [category, setCategory] = useState("todas");
  const [nombre, setNombre] = useState(remembered?.nombre || "");
  const [telefono, setTelefono] = useState(
    remembered?.telefono ? formatPhone(remembered.telefono) : "",
  );
  const [notas, setNotas] = useState("");
  const [remember, setRemember] = useState(true);
  // El cumpleaños se pide una sola vez: en la primera reserva de este cliente
  const askBirthday =
    !reschedule && !remembered?.cumple && myBookings().length === 0;
  const [cumple, setCumple] = useState({ dia: "", mes: "" });
  const [pago, setPago] = useState("local");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(null);

  const service = services.find((s) => s.id === serviceId) || null;
  const pro = (id) => barbers.find((b) => b.id === id);
  const current = steps[step]?.id;

  const slots = useMemo(() => {
    if (!service) return [];
    const args = {
      dateISO: date,
      duration: service.duracion_min,
      busy,
      config,
    };
    return barberId === "any"
      ? slotsForAny({ barbers, ...args })
      : slotsFor({ barber: pro(barberId), ...args });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, date, busy, config, barbers, barberId]);

  // Si alguien toma el horario elegido mientras tanto, se deselecciona.
  useEffect(() => {
    if (
      slot &&
      current === "horario" &&
      !slots.some(
        (s) => s.hora === slot.hora && s.barbero_id === slot.barbero_id,
      )
    )
      setSlot(null);
  }, [slots, slot, current]);

  const phoneOk = Boolean(normalizePhoneAR(telefono));
  const nameOk = isFullName(nombre);

  const go = (i) => {
    setError("");
    setStep(Math.max(0, Math.min(i, steps.length - 1)));
  };
  const next = () => go(step + 1);

  const canContinue = {
    servicio: Boolean(service),
    barbero: Boolean(barberId),
    horario: Boolean(slot),
    datos: nameOk && phoneOk,
    pago: true,
  }[current];

  const submit = async () => {
    setError("");
    if (!service || !slot)
      return go(
        steps.findIndex((s) => s.id === (service ? "horario" : "servicio")),
      );
    setSending(true);
    try {
      const payNote = pago === "transferencia" ? "Paga por transferencia." : "";
      const fullNotes = [notas.trim(), payNote]
        .filter(Boolean)
        .join(" ")
        .slice(0, LIMITS.note);
      const birthday =
        askBirthday && cumple.dia && cumple.mes
          ? cleanBirthday(`${cumple.mes}-${cumple.dia}`)
          : "";
      const input = {
        servicio_id: service.id,
        barbero_id: slot.barbero_id,
        fecha: date,
        hora: slot.hora,
        nombre,
        telefono,
        notas: fullNotes,
        cumple: birthday,
      };
      const r = reschedule
        ? await api.reschedule(reschedule.codigo, reschedule.telefono, input)
        : await api.book(input);
      setSending(false);
      if (!r.ok) {
        setError(r.error);
        refresh();
        return;
      }
      try {
        if (!reschedule && remember) {
          localStorage.setItem(
            REMEMBER_KEY,
            JSON.stringify({
              nombre: nombre.trim(),
              telefono: normalizePhoneAR(telefono),
              barbero_id: slot.barbero_id,
              cumple: true,
            }),
          );
        } else if (!reschedule && !remember)
          localStorage.removeItem(REMEMBER_KEY);
        // Este celular puede cambiar o cancelar los turnos que reservó (ver "Mis turnos")
        if (!reschedule)
          saveMyBooking(r.data.codigo, normalizePhoneAR(telefono));
      } catch {
        /* sin almacenamiento: no pasa nada */
      }
      // Seña online: se va a Mercado Pago a pagarla. El turno ya quedó tomado unos minutos.
      let senaError = "";
      if (!reschedule && r.data.sena_estado === "pendiente") {
        setSending(true);
        const p = await api.startPayment(r.data.codigo, normalizePhoneAR(telefono));
        if (p.ok && p.data?.url) {
          window.location.assign(p.data.url);
          return;
        }
        setSending(false);
        if (p.ok && p.data?.demo) r.data.sena_estado = "pagada";
        else
          senaError =
            p.error ||
            "No se pudo abrir el pago. Tu turno queda guardado unos minutos: pagá la seña desde Mis turnos.";
      }
      setDone({
        ...r.data,
        cliente_nombre: r.data.cliente_nombre || nombre.trim(),
        telefono: reschedule?.telefono || normalizePhoneAR(telefono),
        pago,
        senaError,
      });
      refresh();
      onBooked?.();
    } catch {
      setSending(false);
      setError(
        "No pudimos guardar el turno. Revisá la conexión y probá de nuevo.",
      );
    }
  };

  const onFooter = () => {
    if (current === "datos") {
      setTouched(true);
      if (!canContinue) return;
    }
    if (current === "pago" || reschedule) return submit();
    if (canContinue) next();
  };

  if (done) {
    return (
      <Sheet
        open
        variant="celebrate"
        onClose={onClose}
        title={reschedule ? "Turno cambiado" : "Turno confirmado"}
      >
        <Confirmation
          booking={done}
          config={config}
          pro={pro(done.barbero_id)}
          service={service}
          rescheduled={Boolean(reschedule)}
          onClose={onClose}
        />
      </Sheet>
    );
  }

  const footerLabel = sending
    ? "Reservando…"
    : reschedule
      ? "Confirmar cambio"
      : current === "pago"
        ? service?.sena > 0
          ? `Pagar seña de ${formatARS(service.sena)}`
          : `Confirmar turno`
        : "Seguir";

  return (
    <Sheet
      open
      full
      onClose={onClose}
      onBack={step > 0 ? () => go(step - 1) : undefined}
      title={reschedule ? "Elegí el nuevo horario" : steps[step].title}
      top={
        <div className="border-b border-line px-4 pb-3 pt-2 sm:px-5">
          {!reschedule && (
            <div className="flex gap-1.5" aria-hidden="true">
              {steps.map((s, i) => (
                <span
                  key={s.id}
                  className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-brand" : "bg-sunk"}`}
                />
              ))}
            </div>
          )}
          <p className="sr-only">
            Paso {step + 1} de {steps.length}
          </p>
          <Summary
            service={service}
            barber={
              slot
                ? pro(slot.barbero_id)
                : barberId === "any"
                  ? null
                  : pro(barberId)
            }
            anyBarber={barberId === "any" && !slot && step >= 1}
            date={slot ? date : null}
            slot={slot}
            today={today}
            onJump={reschedule ? null : go}
          />
        </div>
      }
      footer={
        <div className="space-y-2 pb-1">
          <ErrorNote>{error}</ErrorNote>
          <button
            type="button"
            className="btn btn-primary w-full !min-h-[54px] text-[17px]"
            onClick={onFooter}
            disabled={sending || (!canContinue && current !== "datos")}
          >
            {footerLabel}
            {!sending && current !== "pago" && !reschedule && (
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      }
    >
      <div key={current}>
        {current === "servicio" && (
          <ServiceStep
            services={services}
            category={category}
            setCategory={setCategory}
            serviceId={serviceId}
            onPick={(id) => {
              setServiceId(id);
              setSlot(null);
            }}
          />
        )}
        {current === "barbero" && (
          <BarberStep
            barbers={barbers}
            barberId={barberId}
            service={service}
            busy={busy}
            config={config}
            today={today}
            words={words}
            onPick={(id) => {
              setBarberId(id);
              setSlot(null);
            }}
          />
        )}
        {current === "horario" && (
          <TimeStep
            {...{
              config,
              barbers,
              busy,
              barberId,
              date,
              today,
              service,
              slots,
              slot,
            }}
            pro={pro}
            onDate={(d) => {
              setDate(d);
              setSlot(null);
            }}
            onPick={(s) => {
              setSlot(s);
            }}
            onNext={(n) => {
              setDate(n.dateISO);
              setSlot(n.slot);
            }}
          />
        )}
        {current === "datos" && (
          <DataStep
            {...{
              nombre,
              setNombre,
              telefono,
              setTelefono,
              notas,
              setNotas,
              remember,
              setRemember,
              touched,
              nameOk,
              phoneOk,
              remembered,
              words,
              askBirthday,
              cumple,
              setCumple,
            }}
          />
        )}
        {current === "pago" && (
          <PayStep
            {...{ service, slot, date, today, pro, pago, setPago, config }}
          />
        )}
      </div>
    </Sheet>
  );
}

function Summary({ service, barber, anyBarber, date, slot, today, onJump }) {
  const items = [
    service && { k: 0, label: service.nombre },
    (barber || anyBarber) && {
      k: 1,
      label: barber ? first(barber.nombre) : "Cualquiera",
    },
    slot && { k: 2, label: `${fmtDay(date, today)} ${slot.hora}` },
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <div className="scroll-row mt-2.5">
      {items.map((it) =>
        onJump ? (
          <button
            key={it.k}
            type="button"
            onClick={() => onJump(it.k)}
            className="rounded-full bg-sunk px-3 py-1 text-[13px] font-semibold text-ink2 hover:bg-brandSoft"
          >
            {it.label}
          </button>
        ) : (
          <span
            key={it.k}
            className="rounded-full bg-sunk px-3 py-1 text-[13px] font-semibold text-ink2"
          >
            {it.label}
          </span>
        ),
      )}
    </div>
  );
}

function ServiceStep({ services, category, setCategory, serviceId, onPick }) {
  const categories = [...new Set(services.map((s) => s.categoria))];
  const visible =
    category === "todas"
      ? services
      : services.filter((s) => s.categoria === category);
  return (
    <div>
      {categories.length > 1 && (
        <div className="scroll-row -mx-4 mb-3 px-4 sm:-mx-5 sm:px-5">
          {["todas", ...categories].map((c) => (
            <button
              key={c}
              type="button"
              className="chip"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c === "todas" ? "Todo" : c}
            </button>
          ))}
        </div>
      )}
      <ul className="space-y-2">
        {visible.map((s, i) => {
          const on = s.id === serviceId;
          const photo = CATEGORY_PHOTO[s.categoria] || CATEGORY_PHOTO.otros;
          return (
            <li key={category + s.id} className="arrive" style={arrive(i)}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onPick(s.id)}
                className={`flex w-full items-center gap-3 rounded-card border p-2.5 pr-4 text-left transition-colors ${
                  on
                    ? "border-ink bg-brandSoft"
                    : "border-line bg-card hover:border-line2 hover:bg-paper"
                }`}
              >
                <img
                  src={photo.src}
                  alt=""
                  loading="lazy"
                  className="h-14 w-14 shrink-0 rounded-ctl object-cover"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-tight">
                    {s.nombre}
                  </span>
                  <span className="block text-[14px] text-ink3">
                    {fmtDuration(s.duracion_min)}
                  </span>
                </span>
                <span className="num text-[21px] font-semibold">
                  {formatARS(s.precio)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BarberStep({
  barbers,
  barberId,
  service,
  busy,
  config,
  today,
  words,
  onPick,
}) {
  const nextFor = (id) =>
    service
      ? firstAvailable({
          barbers,
          barberId: id,
          duration: service.duracion_min,
          busy,
          config,
          days: 21,
        })
      : null;
  const options = [
    {
      id: "any",
      nombre: "Cualquiera",
      especialidad: `El primer ${words.pro} libre`,
    },
    ...barbers,
  ];
  return (
    <ul className="space-y-2">
      {options.map((b, i) => {
        const n = nextFor(b.id);
        const on = barberId === b.id;
        return (
          <li key={b.id} className="arrive" style={arrive(i)}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onPick(b.id)}
              className={`flex w-full items-center gap-3 rounded-card border p-3 text-left transition-colors ${
                on
                  ? "border-ink bg-brandSoft"
                  : "border-line bg-card hover:border-line2 hover:bg-paper"
              }`}
            >
              {b.id === "any" ? (
                <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-brand text-onBrand">
                  <Sparkles className="h-6 w-6" aria-hidden="true" />
                </span>
              ) : (
                <Avatar pro={b} size={52} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold leading-tight">
                  {b.nombre}
                </span>
                {b.id === "any" && (
                  <span className="block text-[14px] text-ink3">
                    {b.especialidad}
                  </span>
                )}
                {n && (
                  <span className="mt-1 block text-[14px] text-ink2">
                    Próximo libre:{" "}
                    <b className="num text-[16px] text-ink">
                      {fmtDay(n.dateISO, today)} {n.slot.hora}
                    </b>
                  </span>
                )}
              </span>
              <ChevronRight
                className="h-5 w-5 shrink-0 text-ink3"
                aria-hidden="true"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function TimeStep({
  config,
  barbers,
  busy,
  barberId,
  date,
  today,
  service,
  slots,
  slot,
  pro,
  onDate,
  onPick,
  onNext,
}) {
  const days = useMemo(() => {
    const n = Math.min(Number(config.dias_max_reserva) || 30, 21);
    return Array.from({ length: n }, (_, i) => {
      const iso = addDaysISO(today, i);
      const dt = parseISO(iso);
      const works = barbers.some(
        (b) =>
          (barberId === "any" || b.id === barberId) &&
          windowsFor(b, iso).length,
      );
      return {
        iso,
        top: i === 0 ? "Hoy" : i === 1 ? "Mañ" : DAY_SHORT[dt.getUTCDay()],
        num: dt.getUTCDate(),
        month: MONTH_SHORT[dt.getUTCMonth()],
        closed: !works || isDayClosed(busy, iso),
      };
    });
  }, [config.dias_max_reserva, today, barbers, barberId, busy]);

  const nextFree = useMemo(
    () =>
      service
        ? firstAvailable({
            barbers,
            barberId,
            duration: service.duracion_min,
            busy,
            config,
            days: 21,
          })
        : null,
    [service, barbers, barberId, busy, config],
  );

  return (
    <div>
      <DayStrip>
        {days.map((d) => {
          const on = d.iso === date;
          return (
            <button
              key={d.iso}
              type="button"
              aria-pressed={on}
              aria-label={`${fmtDayLong(d.iso)}${d.closed ? ", cerrado" : ""}`}
              onClick={() => onDate(d.iso)}
              className={`flex w-[62px] flex-col items-center rounded-card border py-2 transition-colors ${
                on
                  ? "border-ink bg-ink text-paper"
                  : d.closed
                    ? "border-line bg-paper text-ink3"
                    : "border-line2 bg-card hover:border-ink3"
              }`}
            >
              <span className="text-[13px]">{d.top}</span>
              <span className="num text-[26px] font-bold leading-none">
                {d.num}
              </span>
              <span className="text-[12px]">
                {d.closed ? "cerrado" : d.month}
              </span>
            </button>
          );
        })}
      </DayStrip>
      <p className="mt-4 text-[15px] font-semibold text-ink2">
        {fmtDayLong(date)}
      </p>
      <div className="mt-2">
        {slots.length ? (
          <SlotGrid
            slots={slots}
            slot={slot}
            onPick={onPick}
            showPro={barberId === "any"}
            pro={pro}
          />
        ) : (
          <NoSlots
            date={date}
            next={nextFree}
            onNext={onNext}
            today={today}
            service={service}
            barberId={barberId}
            config={config}
          />
        )}
      </div>
    </div>
  );
}

/** Tira de días deslizable; en computadora, con flechas para moverse. */
function DayStrip({ children }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft < 8,
      end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8,
    });
  };
  useEffect(() => {
    update();
    const el = ref.current;
    el?.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const move = (dir) =>
    ref.current?.scrollBy({
      left: dir * ref.current.clientWidth * 0.75,
      behavior: "smooth",
    });
  const arrow = (dir, hidden, Icon, label) => (
    <div
      className={`pointer-events-none absolute inset-y-0 z-10 hidden w-16 items-center sm:flex ${
        dir < 0
          ? "-left-5 justify-start bg-gradient-to-r pl-2"
          : "-right-5 justify-end bg-gradient-to-l pr-2"
      } from-card via-card/90 to-transparent transition-opacity ${hidden ? "opacity-0" : "opacity-100"}`}
    >
      <button
        type="button"
        onClick={() => move(dir)}
        aria-label={label}
        tabIndex={hidden ? -1 : 0}
        className={`flex h-10 w-10 items-center justify-center rounded-full border border-line2 bg-card text-ink shadow-[0_6px_18px_-8px_rgb(var(--accent)/0.4)] hover:bg-sunk ${
          hidden ? "" : "pointer-events-auto"
        }`}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
  return (
    <div className="relative">
      {arrow(-1, edges.start, ChevronLeft, "Días anteriores")}
      <div
        ref={ref}
        className="scroll-row day-strip -mx-4 px-4 pb-1 sm:-mx-5 sm:px-12"
        role="group"
        aria-label="Día"
      >
        {children}
      </div>
      {arrow(1, edges.end, ChevronRight, "Días siguientes")}
    </div>
  );
}

function SlotGrid({ slots, slot, onPick, showPro, pro }) {
  const groups = [
    ["Mañana", slots.filter((s) => !s.tarde)],
    ["Tarde", slots.filter((s) => s.tarde)],
  ].filter(([, l]) => l.length);
  return (
    <div className="space-y-4">
      {groups.map(([title, list], gi) => (
        <div key={title} className="arrive" style={arrive(gi + 1, 260)}>
          <p className="mb-2 text-[14px] text-ink3">{title}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {list.map((s) => {
              const on =
                slot?.hora === s.hora && slot?.barbero_id === s.barbero_id;
              return (
                <button
                  key={`${s.hora}-${s.barbero_id}`}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPick(s)}
                  className={`flex min-h-[56px] flex-col items-center justify-center rounded-ctl border transition-colors ${
                    on
                      ? "border-brand bg-brand text-onBrand"
                      : "border-line2 bg-card hover:border-brand hover:bg-brandSoft"
                  }`}
                >
                  <span className="num text-[22px] font-semibold leading-none">
                    {s.hora}
                  </span>
                  {showPro && (
                    <span className="mt-0.5 text-[12px] opacity-80">
                      {first(pro(s.barbero_id)?.nombre)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function NoSlots({ date, next, onNext, today, service, barberId, config }) {
  const remembered = readRemembered();
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState(remembered?.nombre || "");
  const [telefono, setTelefono] = useState(
    remembered?.telefono ? formatPhone(remembered.telefono) : "",
  );
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);

  const join = async () => {
    setErr("");
    const r = await api.joinWaitlist({
      nombre,
      telefono,
      consentimiento: consent,
      fecha: date,
      servicio_id: service?.id,
      barbero_id: barberId === "any" ? null : barberId,
    });
    if (!r.ok) return setErr(r.error);
    setSent(true);
    setOpen(false);
  };

  return (
    <div className="rounded-card bg-sunk p-4">
      <p className="font-semibold">
        No quedan horarios {date === today ? "hoy" : "ese día"}.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {next && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNext(next)}
          >
            {fmtDay(next.dateISO, today)} a las {next.slot.hora}
          </button>
        )}
        {!sent && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
          >
            Avisame si se libera
          </button>
        )}
      </div>
      {sent && (
        <p className="mt-3 text-[15px] text-free">
          Listo: si alguien cancela, {config.nombre_negocio} te escribe por
          WhatsApp.
        </p>
      )}
      {open && (
        <div className="mt-4 space-y-3">
          <div>
            <label className="label" htmlFor="w-n">
              Nombre
            </label>
            <input
              id="w-n"
              className="field"
              maxLength={LIMITS.name}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="w-t">
              WhatsApp
            </label>
            <input
              id="w-t"
              className="field num !text-[20px]"
              type="tel"
              inputMode="tel"
              maxLength={LIMITS.phone}
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
            />
          </div>
          <label className="flex cursor-pointer items-start gap-3 text-[15px] text-ink2">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 accent-[rgb(var(--ink))]"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            Acepto que me escriban por WhatsApp solo por esto.
          </label>
          <ErrorNote>{err}</ErrorNote>
          <button
            type="button"
            className="btn btn-accent w-full"
            onClick={join}
            disabled={!consent}
          >
            Anotarme en la lista de espera
          </button>
        </div>
      )}
    </div>
  );
}

const MONTHS_FULL = [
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
const pad2 = (n) => String(n).padStart(2, "0");

function DataStep({
  nombre,
  setNombre,
  telefono,
  setTelefono,
  notas,
  setNotas,
  remember,
  setRemember,
  touched,
  nameOk,
  phoneOk,
  remembered,
  words,
  askBirthday,
  cumple,
  setCumple,
}) {
  return (
    <div className="space-y-4">
      {remembered && (
        <p className="text-[17px] font-semibold">
          Hola de nuevo, {first(remembered.nombre)}. Revisá que esté todo bien.
        </p>
      )}
      <div>
        <label className="label" htmlFor="c-nombre">
          Nombre y apellido
        </label>
        <input
          id="c-nombre"
          className="field"
          autoComplete="name"
          maxLength={LIMITS.name}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          aria-invalid={touched && !nameOk}
        />
        {touched && !nameOk && (
          <p className="mt-1 text-[14px] text-signal">
            Escribí tu nombre y apellido.
          </p>
        )}
      </div>
      <div>
        <label className="label" htmlFor="c-tel">
          WhatsApp
        </label>
        <input
          id="c-tel"
          className="field num !text-[20px]"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="341 555-1234"
          maxLength={LIMITS.phone}
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          aria-invalid={touched && !phoneOk}
          aria-describedby="c-tel-help"
        />
        <p
          id="c-tel-help"
          className={`mt-1 text-[14px] ${touched && !phoneOk ? "text-signal" : "text-ink3"}`}
        >
          Con código de área, sin 0 ni 15. Lo usamos solo para tu turno.
        </p>
      </div>
      {askBirthday && (
        <fieldset>
          <legend className="label">Tu cumpleaños (opcional)</legend>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2">
            <select
              aria-label="Día"
              className="field"
              value={cumple.dia}
              onChange={(e) => setCumple({ ...cumple, dia: e.target.value })}
            >
              <option value="">Día</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i} value={pad2(i + 1)}>
                  {i + 1}
                </option>
              ))}
            </select>
            <select
              aria-label="Mes"
              className="field"
              value={cumple.mes}
              onChange={(e) => setCumple({ ...cumple, mes: e.target.value })}
            >
              <option value="">Mes</option>
              {MONTHS_FULL.map((m, i) => (
                <option key={m} value={pad2(i + 1)}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-1 text-[14px] text-ink3">
            Te lo pedimos una sola vez, para saludarte ese día.
          </p>
        </fieldset>
      )}
      <div>
        <label className="label" htmlFor="c-notas">
          Algo que tenga que saber tu {words.pro} (opcional)
        </label>
        <textarea
          id="c-notas"
          rows={2}
          className="field resize-none"
          maxLength={LIMITS.note - 40}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
        />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink2">
        <input
          type="checkbox"
          className="h-5 w-5 accent-[rgb(var(--ink))]"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
        />
        Recordar mis datos en este celular
      </label>
      <p className="text-[13px] leading-snug text-ink3">
        Al reservar aceptás los{" "}
        <a
          href="#/terminos"
          target="_blank"
          rel="noopener"
          className="underline underline-offset-2"
        >
          términos
        </a>{" "}
        y que usemos tus datos para el turno y sus avisos por WhatsApp, como
        dice la{" "}
        <a
          href="#/privacidad"
          target="_blank"
          rel="noopener"
          className="underline underline-offset-2"
        >
          política de privacidad
        </a>
        .
      </p>
    </div>
  );
}

function PayStep({ service, slot, date, today, pro, pago, setPago, config }) {
  const barber = pro(slot?.barbero_id);
  const [copied, setCopied] = useState(false);
  const options = [
    {
      id: "local",
      icon: Banknote,
      title: "Pago en el local",
      text: "Efectivo, débito, crédito o QR, cuando termines.",
    },
    config.alias_pago && {
      id: "transferencia",
      icon: Landmark,
      title: "Transferencia",
      text: "Te pasamos el alias y pagás cuando quieras.",
    },
  ].filter(Boolean);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(config.alias_pago);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* el navegador no dejó copiar */
    }
  };
  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-card bg-accent text-onAccent">
        <div className="flex items-center gap-4 p-5">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] opacity-80">{fmtDayLong(date)}</p>
            <p className="num text-[56px] font-bold leading-none text-glow">
              {slot?.hora}
            </p>
          </div>
          <Avatar pro={barber} size={52} />
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-dashed border-onAccent/25 p-5 text-[15px]">
          <div>
            <dt className="opacity-70">Servicio</dt>
            <dd className="font-semibold">{service?.nombre}</dd>
          </div>
          <div>
            <dt className="opacity-70">Con</dt>
            <dd className="font-semibold">{barber?.nombre}</dd>
          </div>
          <div>
            <dt className="opacity-70">Duración</dt>
            <dd className="font-semibold">
              {fmtDuration(service?.duracion_min || 0)}
            </dd>
          </div>
          <div>
            <dt className="opacity-70">Total</dt>
            <dd className="num text-[24px] font-bold">
              {formatARS(service?.precio || 0)}
            </dd>
          </div>
        </dl>
      </div>

      {service?.sena > 0 && (
        <div className="rounded-card border border-free/30 bg-free/10 p-4">
          <p className="font-semibold">
            Este servicio se confirma con una seña de{" "}
            <span className="num">{formatARS(service.sena)}</span>
          </p>
          <p className="mt-1 text-[14px] text-ink2">
            La pagás ahora con Mercado Pago y se descuenta del total. Si cancelás
            a tiempo, te la devolvemos.
          </p>
        </div>
      )}

      <fieldset>
        <legend className="mb-2 font-display text-[20px] font-bold [font-stretch:82%]">
          {service?.sena > 0 ? "¿Cómo pagás el resto?" : "¿Cómo pagás?"}
        </legend>
        <div className="space-y-2">
          {options.map((o) => {
            const on = pago === o.id;
            const Icon = o.icon;
            return (
              <label
                key={o.id}
                className={`flex cursor-pointer items-center gap-3 rounded-card border p-3.5 transition-colors ${on ? "border-ink bg-brandSoft" : "border-line bg-card hover:bg-paper"}`}
              >
                <input
                  type="radio"
                  name="pago"
                  className="sr-only"
                  checked={on}
                  onChange={() => setPago(o.id)}
                />
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sunk text-ink">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{o.title}</span>
                  <span className="block text-[14px] text-ink3">{o.text}</span>
                </span>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${on ? "bg-ink text-paper" : "shadow-[inset_0_0_0_2px_rgb(var(--line-2))]"}`}
                  aria-hidden="true"
                >
                  {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
              </label>
            );
          })}
        </div>
        {pago === "transferencia" && config.alias_pago && (
          <div className="fade-in mt-3 flex items-center justify-between gap-3 rounded-card bg-sunk p-3.5">
            <span className="min-w-0">
              <span className="block text-[14px] text-ink3">Alias</span>
              <span className="num block truncate text-[22px] font-bold">
                {config.alias_pago}
              </span>
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm shrink-0"
              onClick={copy}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
        )}
      </fieldset>
      <p className="text-[14px] text-ink3">
        Podés cambiarlo o cancelarlo hasta {config.cancelacion_min_horas} h
        antes, sin costo.
      </p>
    </div>
  );
}

function Confirmation({ booking, config, pro, service, rescheduled, onClose }) {
  const [copied, setCopied] = useState(false);
  const proName = pro?.nombre || "tu barbero";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(booking.codigo);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* el navegador no dejó copiar */
    }
  };
  const shopWa = waLink(
    config.telefono_whatsapp,
    messages.toShop(booking, config, proName),
  );
  const title = rescheduled ? "¡Turno cambiado!" : "¡Turno confirmado!";
  const d = (i) => ({ animationDelay: `${500 + i * 120}ms` });
  return (
    <div className="pb-2 text-center" aria-live="polite">
      <div className="relative mx-auto mt-2 flex h-24 w-24 items-center justify-center">
        <span
          className="ring-burst absolute inset-0 rounded-full border-2 border-glow"
          aria-hidden="true"
        />
        <span
          className="ring-burst absolute inset-0 rounded-full border border-glow/60 [animation-delay:200ms]"
          aria-hidden="true"
        />
        <svg
          viewBox="0 0 52 52"
          className="check-draw h-24 w-24"
          aria-hidden="true"
        >
          <circle
            cx="26"
            cy="26"
            r="24"
            fill="rgb(var(--brand))"
            className="check-disc"
          />
          <path
            d="M15 27l7 7 15-16"
            fill="none"
            stroke="rgb(var(--on-brand))"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="check-path"
          />
        </svg>
      </div>
      <p
        className="arrive mt-5 font-display text-[40px] font-bold leading-none text-onAccent [font-stretch:75%]"
        style={d(0)}
      >
        {title}
      </p>
      <p className="arrive mt-2 text-onAccent/75" style={d(1)}>
        {`Te esperamos, ${first(booking.cliente_nombre) || "nos vemos"}.`}
      </p>
      {booking.senaError && (
        <p
          role="alert"
          className="arrive mt-4 rounded-ctl bg-warnSoft px-3 py-2.5 text-left text-[15px] text-ink"
          style={d(1)}
        >
          {booking.senaError}
        </p>
      )}

      <div
        className="arrive mt-6 overflow-hidden rounded-card bg-onAccent/[0.06] text-left ring-1 ring-onAccent/10"
        style={d(2)}
      >
        <div className="flex items-center gap-4 p-5">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] text-onAccent/70">
              {fmtDayLong(booking.fecha)}
            </p>
            <p className="num text-[60px] font-bold leading-none text-glow">
              {booking.hora_inicio}
            </p>
          </div>
          <Avatar pro={pro} size={58} />
        </div>
        <div className="border-t border-dashed border-onAccent/15 px-5 py-4">
          <p className="text-[17px] font-semibold text-onAccent">
            {booking.servicio_nombre}
          </p>
          {service?.descripcion && (
            <p className="mt-0.5 text-[14px] text-onAccent/65">
              {service.descripcion}
            </p>
          )}
          <p className="mt-2 flex items-center gap-1.5 text-[14px] text-onAccent/65">
            <Clock className="h-4 w-4" aria-hidden="true" />
            {fmtDuration(service?.duracion_min || 30)} con {proName}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-dashed border-onAccent/15 p-5 text-[15px]">
          <div>
            <dt className="text-onAccent/60">
              {booking.sena_estado === "pagada"
                ? `Seña pagada: ${formatARS(booking.sena_monto)}. Resto`
                : booking.pago === "transferencia"
                  ? "Por transferencia"
                  : "Se paga en el local"}
            </dt>
            <dd className="num text-[24px] font-bold text-onAccent">
              {formatARS(
                booking.precio -
                  (booking.sena_estado === "pagada" ? booking.sena_monto : 0),
              )}
            </dd>
          </div>
          <div>
            <dt className="text-onAccent/60">Código del turno</dt>
            <dd>
              <button
                type="button"
                onClick={copy}
                className="num inline-flex items-center gap-1.5 text-[24px] font-bold text-glow"
              >
                {booking.codigo}
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">Copiar código</span>
              </button>
              {copied && (
                <span className="block text-[13px] text-onAccent/70">
                  Copiado
                </span>
              )}
            </dd>
          </div>
        </dl>
        {booking.pago === "transferencia" && config.alias_pago && (
          <p className="border-t border-dashed border-onAccent/15 px-5 py-3 text-[15px] text-onAccent/80">
            Alias:{" "}
            <b className="num text-[18px] text-glow">{config.alias_pago}</b>
          </p>
        )}
      </div>

      <div className="arrive mt-5 grid grid-cols-2 gap-2" style={d(3)}>
        <button
          type="button"
          className="btn btn-primary col-span-2 !min-h-[54px]"
          onClick={() => downloadIcs(booking, config, proName)}
        >
          <CalendarPlus className="h-5 w-5" aria-hidden="true" />
          Agendar en el celular
        </button>
        <a
          className="btn btn-dark"
          href={googleCalendarUrl(booking, config, proName)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Google Calendar
        </a>
        <a
          className="btn btn-dark"
          href={mapsUrl(config)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MapPin className="h-5 w-5" aria-hidden="true" />
          Cómo llegar
        </a>
        {shopWa && (
          <a
            className="btn btn-dark col-span-2"
            href={shopWa}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppIcon className="h-5 w-5" aria-hidden="true" />
            Mandarle el turno al local
          </a>
        )}
      </div>
      <p className="arrive mt-4 text-[14px] text-onAccent/55" style={d(4)}>
        Para cambiarlo o cancelarlo, entrá a “Mis turnos” con el código y tu
        WhatsApp.
      </p>
      <button
        type="button"
        className="arrive mt-3 text-[15px] font-semibold text-onAccent/80 underline underline-offset-4"
        style={d(4)}
        onClick={onClose}
      >
        Listo
      </button>
    </div>
  );
}
