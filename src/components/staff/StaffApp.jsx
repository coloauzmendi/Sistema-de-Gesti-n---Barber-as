import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ExternalLink,
  LogOut,
  Plus,
  Menu,
  Repeat,
  Scissors,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Users,
  Wallet,
} from "lucide-react";
import { api, mode } from "../../lib/dataService.js";
import { buildBusy, vocab } from "../../lib/booking.js";
import { buildClients } from "../../lib/crm.js";
import { businessToUtc, todayISO, toHHMM, toMin } from "../../lib/time.js";
import { BrandMark, Sheet, Toast, useBrandIcon } from "../ui.jsx";
import { AbonosSheet, ProductsSheet, ReviewsSheet } from "./Extras.jsx";
import { StaffCtx } from "./context.js";
import Login, { NewPassword } from "./Login.jsx";
import Agenda from "./Agenda.jsx";
import Cash from "./Cash.jsx";
import SettingsSection from "./Settings.jsx";
import Team from "./Team.jsx";
import Clients from "./Clients.jsx";
import { NewBookingSheet } from "./sheets.jsx";

const IDLE_LIMIT_MS = 12 * 60 * 60 * 1000; // sesión cerrada tras 12 h sin uso

export default function StaffApp() {
  const [user, setUser] = useState(undefined);
  const [sessionError, setSessionError] = useState("");
  // Llegó desde el link del correo de "Olvidé mi contraseña"
  const [recovering, setRecovering] = useState(
    () =>
      mode !== "demo" &&
      new URLSearchParams(window.location.search).has("recuperar"),
  );

  useEffect(() => {
    api.getSession().then((r) => {
      if (!r.ok) setSessionError(r.error);
      setUser(r.ok ? r.data : null);
    });
  }, []);

  if (recovering)
    return (
      <NewPassword
        onDone={() => {
          // Saca el código del correo de la dirección y entra
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}#/equipo`,
          );
          setRecovering(false);
          api.getSession().then((r) => setUser(r.ok ? r.data : null));
        }}
      />
    );
  if (user === undefined) return <Splash text="Abriendo la agenda…" />;
  if (!user) return <Login initialError={sessionError} onLogin={setUser} />;
  return (
    <Workspace
      user={user}
      onLogout={() => api.signOut().then(() => setUser(null))}
    />
  );
}

function Splash({ text }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 text-ink3">
      <BrandMark size={44} />
      <p>{text}</p>
    </main>
  );
}

function Workspace({ user, onLogout }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [newOpen, setNewOpen] = useState(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tab, setTab] = useState("turnos");
  const isAdmin = user.rol === "admin";
  const knownIds = useRef(null);
  useBrandIcon(state?.config.nombre_negocio);

  const notify = useCallback((message, tone = "ok", action = null) => {
    setToast({ message, tone, action });
    clearTimeout(notify.t);
    notify.t = setTimeout(() => setToast(null), action ? 7000 : 3200);
  }, []);

  const load = useCallback(async () => {
    const r = await api.loadStaff();
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError("");
    const visible = isAdmin
      ? r.data.bookings
      : r.data.bookings.filter((b) => b.barbero_id === user.barbero_id);
    // Aviso cuando entra un turno nuevo desde la web
    const ids = new Set(visible.map((b) => b.id));
    if (knownIds.current) {
      const fresh = visible.filter(
        (b) => !knownIds.current.has(b.id) && b.origen === "web",
      );
      if (fresh.length)
        notify(
          `Nuevo turno web: ${fresh[0].cliente_nombre}, ${fresh[0].hora_inicio}`,
        );
    }
    knownIds.current = ids;
    setState({ ...r.data, bookings: visible });
  }, [isAdmin, user.barbero_id, notify]);

  useEffect(() => {
    load();
    let t;
    const unsub = api.subscribe(() => {
      clearTimeout(t);
      t = setTimeout(load, 250);
    });
    return () => {
      clearTimeout(t);
      unsub();
    };
  }, [load]);

  // Cierre por inactividad
  useEffect(() => {
    let last = Date.now();
    const bump = () => (last = Date.now());
    const check = setInterval(
      () => Date.now() - last > IDLE_LIMIT_MS && onLogout(),
      60000,
    );
    ["pointerdown", "keydown", "visibilitychange"].forEach((ev) =>
      document.addEventListener(ev, bump),
    );
    return () => {
      clearInterval(check);
      ["pointerdown", "keydown", "visibilitychange"].forEach((ev) =>
        document.removeEventListener(ev, bump),
      );
    };
  }, [onLogout]);

  // Reloj: la agenda se recalcula sola cada 30 s
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(i);
  }, []);

  // Los turnos que ya terminaron quedan atendidos y cobrados solos: el dueño no toca nada,
  // salvo "No vino". En producción también lo hace la base cada 5 minutos (pg_cron).
  const closing = useRef(false);
  useEffect(() => {
    if (!state || closing.current) return;
    const t = now.getTime();
    const pending = state.bookings.some(
      (b) =>
        ["confirmado", "en_silla"].includes(b.estado) &&
        (businessToUtc(b.fecha, b.hora_fin)?.getTime() ?? Infinity) <= t,
    );
    if (!pending) return;
    closing.current = true;
    api
      .completePast()
      .then((r) => {
        if (mode !== "demo" && r.ok && r.data) load();
      })
      .finally(() => {
        closing.current = false;
      });
  }, [state, now, load]);

  // Demo: simula los mensajes automáticos (en producción los manda el servidor, ver docs/RECORDATORIOS.md)
  useEffect(() => {
    if (mode !== "demo" || !state) return;
    // Pedido de reseña: 90 minutos después de cobrar
    if (state.config.resena_auto && state.config.link_resenas) {
      state.bookings
        .filter(
          (b) =>
            b.estado === "completado" &&
            b.completado_en &&
            !b.resena_pedida_en &&
            b.cliente_telefono,
        )
        .filter(
          (b) =>
            now.getTime() - new Date(b.completado_en).getTime() >= 90 * 60000,
        )
        .forEach((b) =>
          api.updateBooking(b.id, {
            resena_pedida_en: new Date().toISOString(),
          }),
        );
    }
    if (!state.config.recordatorio_auto) return;
    const ahead = (Number(state.config.recordatorio_min) || 60) * 60000;
    const t = now.getTime();
    state.bookings
      .filter(
        (b) =>
          !b.recordado_en && b.cliente_telefono && b.estado === "confirmado",
      )
      .filter((b) => {
        const start = businessToUtc(b.fecha, b.hora_inicio)?.getTime();
        return start && start > t && start - t <= ahead;
      })
      .forEach((b) =>
        api.updateBooking(b.id, { recordado_en: new Date().toISOString() }),
      );
  }, [state, now]);

  const ctx = useMemo(() => {
    if (!state) return null;
    const run = async (promise, okMsg) => {
      const r = await promise;
      if (!r.ok) notify(r.error, "error");
      else {
        if (okMsg) notify(okMsg);
        if (mode !== "demo") load();
      }
      return r;
    };
    const today = todayISO(now);
    return {
      ...state,
      user,
      isAdmin,
      now,
      today,
      words: vocab(state.config),
      busy: buildBusy(state.bookings, state.blocks),
      clients: buildClients(state.bookings, state.fichas, today),
      pro: (id) => state.barbers.find((b) => b.id === id),
      service: (id) => state.services.find((s) => s.id === id),
      notify,
      openNew: (preset = {}) => setNewOpen(preset),
      act: {
        createBooking: (b) => run(api.createBooking(b), "Turno cargado."),
        updateBooking: (id, patch, msg) =>
          run(api.updateBooking(id, patch), msg),
        createBlock: (k) => run(api.createBlock(k), "Horario bloqueado."),
        deleteBlock: (id) => run(api.deleteBlock(id), "Bloqueo quitado."),
        deleteBooking: (id) => run(api.deleteBooking(id), "Turno borrado."),
        manageAccess: (body) => run(api.manageAccess(body)),
        // Arrastrar un turno en el calendario: misma duración, otro día u hora. Se puede deshacer.
        moveBooking: async (b, fecha, hora) => {
          const dur =
            Number(b.duracion_min) || toMin(b.hora_fin) - toMin(b.hora_inicio);
          const before = {
            fecha: b.fecha,
            hora_inicio: b.hora_inicio,
            hora_fin: b.hora_fin,
            recordado_en: b.recordado_en ?? null,
            respuesta_cliente: b.respuesta_cliente ?? null,
          };
          const r = await run(
            api.updateBooking(b.id, {
              fecha,
              hora_inicio: hora,
              hora_fin: toHHMM(toMin(hora) + dur),
              // Horario nuevo: el recordatorio se vuelve a mandar
              recordado_en: null,
              respuesta_cliente: null,
            }),
          );
          if (r.ok)
            notify(
              `Turno de ${b.cliente_nombre.split(" ")[0]} movido a las ${hora}.`,
              "ok",
              {
                label: "Deshacer",
                run: async () => {
                  setToast(null);
                  await run(
                    api.updateBooking(b.id, before),
                    "Listo, quedó como estaba.",
                  );
                },
              },
            );
          return r;
        },
        saveService: (s) => run(api.saveService(s), "Servicio guardado."),
        saveBarber: (b) => run(api.saveBarber(b), "Guardado."),
        saveConfig: (c) => run(api.saveConfig(c), "Datos del local guardados."),
        saveFicha: (tel, notas) =>
          run(api.saveFicha(tel, notas), "Ficha guardada."),
        updateWaitlist: (id, estado) => run(api.updateWaitlist(id, estado)),
        saveRow: (table, row, msg = "Guardado.") =>
          run(api.saveRow(table, row), msg),
        deleteRow: (table, id, msg = "Borrado.") =>
          run(api.deleteRow(table, id), msg),
        sellProduct: (v) => run(api.sellProduct(v), "Venta cargada."),
      },
    };
  }, [state, user, isAdmin, now, notify, load]);

  if (!ctx) {
    return error ? (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-ink2">{error}</p>
        <button type="button" className="btn btn-primary" onClick={load}>
          Reintentar
        </button>
      </main>
    ) : (
      <Splash text="Cargando turnos…" />
    );
  }

  const tabs = [
    { id: "turnos", label: "Turnos", icon: CalendarDays },
    { id: "plata", label: "Caja", icon: Wallet },
    ...(isAdmin
      ? [
          { id: "barberos", label: ctx.words.Pros, icon: Scissors },
          { id: "clientes", label: "Clientes", icon: Users },
          { id: "abonos", label: "Abonos", icon: Repeat },
          { id: "productos", label: "Productos", icon: ShoppingBag },
          { id: "resenas", label: "Reseñas", icon: Star },
          { id: "editar", label: "Editar", icon: SlidersHorizontal },
        ]
      : []),
  ];
  const go = (id) => {
    setTab(id);
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  };
  // Celular: abajo van los de todos los días; el resto, en "Más"
  const BOTTOM = ["turnos", "plata", "clientes"];
  const bottomTabs = isAdmin
    ? [
        ...tabs.filter((t) => BOTTOM.includes(t.id)),
        { id: "mas", label: "Más", icon: Menu },
      ]
    : tabs;
  const moreTabs = tabs.filter((t) => !BOTTOM.includes(t.id));

  return (
    <StaffCtx.Provider value={ctx}>
      <div className="min-h-dvh pb-28 lg:pb-0">
        {/* Computadora: menú a la izquierda */}
        <aside
          className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-card px-4 py-5 lg:flex"
          aria-label="Menú del panel"
        >
          <div className="flex items-center gap-2.5 px-2">
            <BrandMark name={ctx.config.nombre_negocio} size={36} />
            <div className="min-w-0 leading-tight">
              <p className="truncate font-semibold">
                {ctx.config.nombre_negocio}
              </p>
              <p className="truncate text-[13px] text-ink3">
                {user.nombre}
                {mode === "demo" && ", demo"}
              </p>
            </div>
          </div>
          <nav className="mt-8 space-y-1" aria-label="Secciones">
            {tabs.map(({ id, label, icon: Icon }) => {
              const on = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => go(id)}
                  aria-current={on ? "page" : undefined}
                  className={`flex w-full items-center gap-3 rounded-ctl px-3 py-2.5 text-left text-[16px] font-semibold transition-colors ${on ? "bg-ink text-paper" : "text-ink2 hover:bg-sunk hover:text-ink"}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>
          <div className="mt-auto space-y-1 border-t border-line pt-4">
            <a
              href="#/"
              className="flex items-center gap-3 rounded-ctl px-3 py-2.5 text-[15px] text-ink2 hover:bg-sunk hover:text-ink"
            >
              <ExternalLink className="h-[18px] w-[18px]" aria-hidden="true" />
              Ver la web
            </a>
            <button
              type="button"
              onClick={onLogout}
              className="flex w-full items-center gap-3 rounded-ctl px-3 py-2.5 text-left text-[15px] text-ink2 hover:bg-sunk hover:text-ink"
            >
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
              Cerrar sesión
            </button>
          </div>
        </aside>

        <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur lg:hidden">
          <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandMark name={ctx.config.nombre_negocio} size={32} />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[15px] font-semibold">
                  {ctx.config.nombre_negocio}
                </p>
                <p className="truncate text-[13px] text-ink3">
                  {user.nombre}
                  {mode === "demo" && ", modo demo"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <a href="#/" className="btn btn-ghost btn-sm">
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Ver la web</span>
                <span className="sm:hidden">Web</span>
              </a>
              <button
                type="button"
                onClick={onLogout}
                className="btn btn-ghost btn-sm !w-10 !p-0"
                aria-label="Cerrar sesión"
              >
                <LogOut className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        </header>

        {error && (
          <p className="bg-signalSoft px-4 py-2 text-center text-[14px] text-signal lg:ml-60">
            {error}
          </p>
        )}

        <main
          key={tab}
          className="tab-in mx-auto max-w-2xl px-4 pt-6 lg:ml-60 lg:mr-0 lg:max-w-none lg:px-8 lg:pb-12 lg:pt-8"
        >
          {tab === "turnos" && <Agenda />}
          {tab === "plata" && <Cash />}
          {tab === "barberos" && isAdmin && <Team />}
          {tab === "clientes" && isAdmin && <Clients />}
          {tab === "abonos" && isAdmin && <AbonosSheet inline />}
          {tab === "productos" && isAdmin && <ProductsSheet inline />}
          {tab === "resenas" && isAdmin && <ReviewsSheet inline />}
          {tab === "editar" && isAdmin && <SettingsSection />}
        </main>

        {tab === "turnos" && (
          <button
            type="button"
            onClick={() => setNewOpen({})}
            className="btn btn-primary fixed bottom-[88px] right-4 z-30 lg:hidden !h-14 !min-h-14 !px-5 shadow-[0_6px_20px_rgb(var(--ink)/0.25)] sm:right-[max(1rem,calc(50vw-21rem))]"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            Turno
          </button>
        )}

        <nav
          aria-label="Secciones"
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pt-1.5 backdrop-blur lg:hidden"
        >
          <div
            className={`mx-auto grid max-w-2xl ${bottomTabs.length === 4 ? "grid-cols-4" : "grid-cols-2"}`}
          >
            {bottomTabs.map(({ id, label, icon: Icon }) => {
              const on =
                id === "mas" ? moreTabs.some((t) => t.id === tab) : tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => (id === "mas" ? setMoreOpen(true) : go(id))}
                  aria-current={on ? "page" : undefined}
                  className={`flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-1 text-[12px] font-semibold transition-colors ${on ? "text-ink" : "text-ink3 hover:text-ink2"}`}
                >
                  <span
                    className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${on ? "bg-brandSoft text-brand" : ""}`}
                  >
                    <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                  </span>
                  {label}
                </button>
              );
            })}
          </div>
        </nav>

        <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Más">
          <ul className="card divide-y divide-line overflow-hidden">
            {moreTabs.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => go(id)}
                  aria-current={tab === id ? "page" : undefined}
                  className={`flex w-full items-center gap-3 px-4 py-3.5 text-left text-[16px] font-semibold hover:bg-paper ${tab === id ? "text-brand" : ""}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
        <NewBookingSheet preset={newOpen} onClose={() => setNewOpen(null)} />
        <Toast toast={toast} />
      </div>
    </StaffCtx.Provider>
  );
}
