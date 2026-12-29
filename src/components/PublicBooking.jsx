import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowUpRight,
  AtSign,
  CalendarCheck,
  Check,
  ChevronRight,
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
  Zap,
} from "lucide-react";
import { api, mode } from "../lib/dataService.js";
import { smoothScrollTo } from "../lib/scroll.js";
import { canClientCancel, firstAvailable, formatARS } from "../lib/booking.js";
import { mapsUrl, messages, safeInstagram, waLink } from "../lib/links.js";
import { fmtDay, fmtDayLong, fmtDuration, todayISO } from "../lib/time.js";
import { isFullName, LIMITS } from "../lib/validate.js";
import BookingWizard, { myBookings, REMEMBER_KEY } from "./BookingWizard.jsx";
import {
  Avatar,
  BrandMark,
  ErrorNote,
  safePhoto,
  Sheet,
  StatusPill,
  Toast,
  Wordmark,
  WhatsAppIcon,
} from "./ui.jsx";
import {
  CATEGORY_PHOTO,
  CREDITS,
  GALLERY,
  HERO,
  LOCAL,
} from "./site/photos.js";
import ProductsPage from "./site/ProductsPage.jsx";
import Legal from "./site/Legal.jsx";
import { CutLine, HairText } from "./site/CutIntro.jsx";

export default function PublicBooking({ page = "publico" }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(0);

  const refresh = useCallback(async () => {
    const r = await api.loadPublic();
    if (r.ok) {
      setData(r.data);
      setLoadError("");
    } else setLoadError(r.error);
  }, []);

  useEffect(() => {
    refresh();
    // Demo: cambios en otra pestaña. Producción: refresco cada minuto y al volver a la pestaña.
    const unsub = mode === "demo" ? api.subscribe(refresh) : () => {};
    const timer = setInterval(refresh, 60000);
    const onFocus = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      unsub();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);

  const notify = (message, tone = "ok") => {
    setToast({ message, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };

  if (!data) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-accent p-6 text-center text-onAccent">
        <BrandMark size={72} />
        {loadError ? (
          <>
            <p className="text-onAccent/80">{loadError}</p>
            <button type="button" className="btn btn-primary" onClick={refresh}>
              Reintentar
            </button>
          </>
        ) : (
          <p className="text-onAccent/60">Cargando…</p>
        )}
      </main>
    );
  }

  if (page === "productos") return <ProductsPage data={data} />;
  if (page === "terminos" || page === "privacidad")
    return <Legal kind={page} data={data} />;
  return <Site data={data} refresh={refresh} notify={notify} toast={toast} />;
}

// La entrada se ve en cada carga de la página; al volver de Productos (sin recargar) no se repite.
// El margen de 1,5 s cubre el doble montaje de React en desarrollo.
let introStart;
function introAlreadySeen() {
  const now = Date.now();
  if (introStart === undefined) introStart = now;
  return now - introStart > 1500;
}

/** Retraso de entrada escalonado (ms) para las piezas de la portada. */
const delay = (ms) => ({ "--d": `${ms}ms` });

function Site({ data, refresh, notify, toast }) {
  const { config, services, barbers, busy, productos = [], planes = [] } = data;
  const today = todayISO();
  const [wizard, setWizard] = useState(null); // { start } | { reschedule }
  const [lookupOpen, setLookupOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const heroRef = useRef(null);
  const line2Ref = useRef(null);

  // Menú del celular: Escape lo cierra y la página de atrás no se mueve
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.documentElement.classList.add("menu-open");
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.classList.remove("menu-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // El encabezado pasa de transparente (sobre la foto) a sólido al bajar.
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(
      ([e]) => setScrolled(!e.isIntersecting),
      { rootMargin: "-72px 0px 0px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // La entrada con la tijera se ve una vez por visita (al volver de Productos no se repite)
  useLayoutEffect(() => {
    if (introAlreadySeen())
      document.documentElement.classList.add("intro-done");
  }, []);

  // Fondo oscuro detrás de las barras del navegador (iPhone) mientras se ve la web pública.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("site-dark");
    const t = setTimeout(() => root.classList.add("intro-done"), 6000);
    return () => {
      clearTimeout(t);
      root.classList.remove("site-dark", "intro-done");
    };
  }, []);

  const next = useMemo(
    () =>
      services[0]
        ? firstAvailable({
            barbers,
            barberId: "any",
            duration: services[0].duracion_min,
            busy,
            config,
            days: 21,
          })
        : null,
    [services, barbers, busy, config],
  );

  const book = (start = {}) => setWizard({ start });
  const pro = (id) => barbers.find((b) => b.id === id);
  const shopWa = waLink(config.telefono_whatsapp, messages.ask(config));
  const ig = safeInstagram(config.instagram);
  const categories = [...new Set(services.map((s) => s.categoria))];
  const city = String(config.ciudad || "").split(",")[0];
  const solid = scrolled || menuOpen;
  const sections = [
    ["#servicios", "Servicios"],
    ["#barberos", "Barberos"],
    ["#local", "El local"],
  ];
  const navLink = `rounded-full px-3 py-2 text-[15px] font-semibold transition-colors ${scrolled ? "text-ink2 hover:bg-sunk" : "text-onAccent/90 hover:bg-onAccent/10"}`;

  return (
    <div className="min-h-dvh">
      {/* Encabezado */}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
          solid
            ? "border-b border-line bg-paper/95 backdrop-blur-md"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div
          className="enter-down mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6"
          style={delay(3950)}
        >
          <a
            href="#inicio"
            onClick={(e) => {
              setMenuOpen(false);
              smoothScrollTo(e);
            }}
            className="min-w-0"
            aria-label={`${config.nombre_negocio}, inicio`}
          >
            <Wordmark
              name={config.nombre_negocio}
              size={40}
              tone={solid ? "dark" : "light"}
            />
          </a>
          {/* Computadora */}
          <nav
            className="hidden items-center gap-1 md:flex"
            aria-label="Secciones"
          >
            {sections.map(([href, label]) => (
              <a
                key={href}
                href={href}
                onClick={smoothScrollTo}
                className={navLink}
              >
                {label}
              </a>
            ))}
            <button
              type="button"
              className={navLink}
              onClick={() => setLookupOpen(true)}
            >
              Mis turnos
            </button>
            {scrolled && (
              <button
                type="button"
                className="btn btn-primary btn-sm fade-in ml-1"
                onClick={() => book()}
              >
                Sacar turno
              </button>
            )}
            {productos.length > 0 && (
              <a
                href="#/productos"
                className={`ml-2 inline-flex items-center gap-2 rounded-full border px-4 py-[7px] text-[15px] font-semibold transition-colors ${
                  scrolled
                    ? "border-ink/25 text-ink hover:border-ink hover:bg-sunk"
                    : "border-onAccent/40 text-onAccent hover:border-onAccent hover:bg-onAccent/10"
                }`}
              >
                Productos
                <ShoppingBag className="h-[17px] w-[17px]" aria-hidden="true" />
              </a>
            )}
            <a
              href="#/equipo"
              className={`${navLink} ml-1 inline-flex items-center gap-1.5`}
            >
              <User className="h-[18px] w-[18px]" aria-hidden="true" />
              Ingresar
            </a>
          </nav>
          {/* Celular */}
          <div className="flex items-center md:hidden">
            <a
              href="#/equipo"
              className={`inline-flex h-12 w-12 items-center justify-center rounded-full ${solid ? "text-ink" : "text-onAccent"}`}
              aria-label="Ingresar al panel del local"
            >
              <User className="h-6 w-6" aria-hidden="true" />
            </a>
            <button
              type="button"
              className={`-mr-2 inline-flex h-12 w-12 items-center justify-center rounded-full md:hidden ${solid ? "text-ink" : "text-onAccent"}`}
              aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={menuOpen}
              aria-controls="menu-movil"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? (
                <X className="h-7 w-7" aria-hidden="true" />
              ) : (
                <Menu className="h-7 w-7" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>
      {menuOpen && (
        <div
          id="menu-movil"
          className="fixed inset-0 z-30 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú"
        >
          <button
            type="button"
            className="menu-veil absolute inset-0 bg-accent/40"
            aria-label="Cerrar menú"
            tabIndex={-1}
            onClick={() => setMenuOpen(false)}
          />
          <nav
            className="menu-panel absolute inset-x-0 top-0 rounded-b-[28px] bg-paper px-5 pb-6 pt-[84px]"
            aria-label="Secciones"
          >
            <ul>
              {sections.map(([href, label], i) => (
                <li
                  key={href}
                  className="menu-item border-b border-line"
                  style={{ animationDelay: `${60 + i * 50}ms` }}
                >
                  <a
                    href={href}
                    className="flex items-center justify-between py-4 text-[24px] font-semibold [font-stretch:80%]"
                    onClick={(e) => {
                      setMenuOpen(false);
                      smoothScrollTo(e);
                    }}
                  >
                    {label}
                    <ChevronRight
                      className="h-5 w-5 text-ink3"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              ))}
              <li
                className="menu-item border-b border-line"
                style={{ animationDelay: `${60 + sections.length * 50}ms` }}
              >
                <button
                  type="button"
                  className="flex w-full items-center justify-between py-4 text-left text-[24px] font-semibold [font-stretch:80%]"
                  onClick={() => {
                    setMenuOpen(false);
                    setLookupOpen(true);
                  }}
                >
                  Mis turnos
                  <ChevronRight
                    className="h-5 w-5 text-ink3"
                    aria-hidden="true"
                  />
                </button>
              </li>
              {productos.length > 0 && (
                <li
                  className="menu-item border-b border-line"
                  style={{
                    animationDelay: `${60 + (sections.length + 1) * 50}ms`,
                  }}
                >
                  <a
                    href="#/productos"
                    className="flex items-center justify-between py-4 text-[24px] font-semibold [font-stretch:80%]"
                    onClick={() => setMenuOpen(false)}
                  >
                    Productos
                    <ShoppingBag
                      className="h-5 w-5 text-ink3"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              )}
            </ul>
            <button
              type="button"
              className="menu-item btn btn-primary mt-5 w-full"
              style={{ animationDelay: `${60 + (sections.length + 2) * 50}ms` }}
              onClick={() => {
                setMenuOpen(false);
                book();
              }}
            >
              Sacar turno
            </button>
          </nav>
        </div>
      )}

      <main>
        {/* Portada: ocupa toda la pantalla, composición centrada que entra por tiempos */}
        <section
          id="inicio"
          ref={heroRef}
          className="hero-screen relative isolate overflow-hidden bg-accent text-onAccent"
        >
          <img
            src={HERO.src}
            srcSet={HERO.srcSet}
            sizes="100vw"
            alt="Interior de la barbería: sillones de cuero, espejos y lámparas sobre una pared de ladrillo"
            fetchpriority="high"
            className="hero-zoom absolute inset-0 -z-10 h-full w-full object-cover saturate-[.45]"
          />
          <div
            className="hero-veil absolute inset-0 -z-10"
            aria-hidden="true"
          />

          <div className="hero-inner mx-auto flex max-w-4xl flex-col items-center justify-center px-5 pb-8 pt-[76px] text-center">
            <span className="logo-spin" style={delay(3500)}>
              <BrandMark size={76} />
            </span>
            {/* La tijera recorta: línea 1 de izquierda a derecha, línea 2 de vuelta, y la bajada */}
            <h1 className="hero-title mt-6 leading-[0.88] text-onAccent [font-stretch:72%]">
              <CutLine at={350} dur={950}>
                El corte
              </CutLine>
              <CutLine
                at={1400}
                dur={1000}
                reverse
                fall={110}
                lineRef={line2Ref}
              >
                que <span className="text-glow">necesitás.</span>
              </CutLine>
            </h1>
            {/* La bajada se arma con los pelos que caen de la segunda línea */}
            <p className="soft-backdrop relative mt-5 text-[17px] text-onAccent/90 sm:text-[19px]">
              <HairText
                lines={[config.bajada, "Reservás en un minuto, sin llamar."]}
                at={1400}
                dur={1000}
                trackRef={line2Ref}
              />
            </p>
            <div className="mt-8 flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
              <button
                type="button"
                className="btn btn-primary pop-up !min-h-[56px] px-8 text-[17px]"
                style={delay(3800)}
                onClick={() => book()}
              >
                <CalendarCheck className="h-5 w-5" aria-hidden="true" />
                Sacar turno
              </button>
              {shopWa && (
                <a
                  href={shopWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn pop-up !min-h-[56px] border-onAccent/30 bg-accent/40 px-8 text-[17px] text-onAccent hover:bg-onAccent/15"
                  style={delay(3930)}
                >
                  <WhatsAppIcon className="h-5 w-5" aria-hidden="true" />
                  Enviar un mensaje
                </a>
              )}
            </div>
            {next && (
              <div
                className="enter mt-6 flex justify-center"
                style={delay(4150)}
              >
                <button
                  type="button"
                  onClick={() =>
                    book({
                      serviceId: services[0].id,
                      barberId: "any",
                      date: next.dateISO,
                      slot: next.slot,
                      step: 3,
                    })
                  }
                  className="flex items-center gap-2.5 rounded-full border border-onAccent/15 bg-accent/60 py-1.5 pl-1.5 pr-4 text-left text-[15px] transition-colors hover:bg-accent/80"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-onBrand">
                    <Zap className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    Próximo libre:{" "}
                    <b className="font-semibold">
                      {fmtDay(next.dateISO, today)}
                    </b>{" "}
                    <b className="num text-[18px]">{next.slot.hora}</b> con{" "}
                    {pro(next.slot.barbero_id)?.nombre.split(" ")[0]}
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Servicios */}
        <section
          id="servicios"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24"
          aria-labelledby="sv-h"
        >
          <SectionTitle
            id="sv-h"
            title="Servicios y precios"
            text="Tocá un servicio y reservalo directo."
          />
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            {categories.map((cat) => {
              const photo = CATEGORY_PHOTO[cat] || CATEGORY_PHOTO.otros;
              return (
                <article key={cat} className="card overflow-hidden">
                  <div className="relative h-36 sm:h-44">
                    <img
                      src={photo.src}
                      alt={photo.alt}
                      loading="lazy"
                      className="h-full w-full object-cover saturate-[.55]"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-accent/85 via-accent/20 to-transparent"
                      aria-hidden="true"
                    />
                    <h3 className="absolute bottom-3 left-4 text-[30px] text-onAccent">
                      {cat}
                    </h3>
                  </div>
                  <ul className="divide-y divide-line">
                    {services
                      .filter((s) => s.categoria === cat)
                      .map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => book({ serviceId: s.id, step: 1 })}
                            className="group flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-paper"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold leading-tight">
                                {s.nombre}
                              </span>
                              <span className="block text-[14px] text-ink3">
                                {fmtDuration(s.duracion_min)}
                                {s.descripcion ? `. ${s.descripcion}` : ""}
                              </span>
                            </span>
                            <span className="num text-[21px] font-semibold">
                              {formatARS(s.precio)}
                            </span>
                            <ChevronRight
                              className="h-5 w-5 shrink-0 text-ink3 transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
                              aria-hidden="true"
                            />
                          </button>
                        </li>
                      ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </section>

        {/* Abonos mensuales */}
        {planes.length > 0 && (
          <section
            id="abonos"
            className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24"
            aria-labelledby="ab-h"
          >
            <SectionTitle
              id="ab-h"
              title="Abonos mensuales"
              text="Pagás una vez por mes y tenés tus cortes asegurados."
            />
            <div
              className={`mt-10 grid grid-cols-1 gap-4 ${planes.length > 1 ? "md:grid-cols-2" : ""} ${planes.length > 2 ? "lg:grid-cols-3" : ""}`}
            >
              {planes.map((p, i) => {
                const wa = waLink(
                  config.telefono_whatsapp,
                  messages.wantPlan(p, config),
                );
                const featured = i === planes.length - 1 && planes.length > 1;
                return (
                  <article
                    key={p.id}
                    className={`flex flex-col rounded-card p-6 sm:p-8 ${featured ? "bg-accent text-onAccent" : "card"}`}
                  >
                    <h3 className="text-[28px] leading-none">{p.nombre}</h3>
                    <p className="mt-5 flex items-baseline gap-1.5">
                      <span className="num text-[44px] font-bold leading-none">
                        {formatARS(p.precio)}
                      </span>
                      <span
                        className={featured ? "text-onAccent/65" : "text-ink3"}
                      >
                        por mes
                      </span>
                    </p>
                    <ul className="mt-5 space-y-2 text-[16px]">
                      <li className="flex gap-2.5">
                        <Check
                          className={`mt-0.5 h-5 w-5 shrink-0 ${featured ? "text-glow" : "text-brand"}`}
                          aria-hidden="true"
                        />
                        {p.cortes_mes} {p.cortes_mes === 1 ? "corte" : "cortes"}{" "}
                        por mes
                      </li>
                      {p.descripcion && (
                        <li className="flex gap-2.5">
                          <Check
                            className={`mt-0.5 h-5 w-5 shrink-0 ${featured ? "text-glow" : "text-brand"}`}
                            aria-hidden="true"
                          />
                          <span
                            className={
                              featured ? "text-onAccent/85" : "text-ink2"
                            }
                          >
                            {p.descripcion}
                          </span>
                        </li>
                      )}
                    </ul>
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`btn mt-8 w-full ${featured ? "btn-primary" : "btn-ghost"}`}
                      >
                        <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
                        Lo quiero
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Trabajos */}
        <section
          className="bg-accent py-16 text-onAccent sm:py-24"
          aria-labelledby="tr-h"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionTitle
              id="tr-h"
              dark
              title="Hecho acá"
              text="Fades, navaja, tijera y barba con toalla tibia."
            />
          </div>
          {/* Celular: las fotos pasan solas, despacio. Compu: grilla de 3 */}
          <div className="marquee-mask mt-10 overflow-hidden md:mx-auto md:max-w-6xl md:overflow-visible md:px-6">
            <div className="marquee-track flex w-max md:grid md:w-auto md:grid-cols-3 md:gap-3">
              {[0, 1].map((copy) =>
                GALLERY.map((g) => (
                  <figure
                    key={copy + g.src}
                    aria-hidden={copy ? "true" : undefined}
                    className={`w-[64vw] max-w-[300px] shrink-0 pr-3 md:w-auto md:max-w-none md:pr-0 ${copy ? "md:hidden" : ""}`}
                  >
                    <img
                      src={g.src}
                      alt={copy ? "" : g.alt}
                      loading="lazy"
                      className="aspect-[4/5] w-full rounded-card object-cover saturate-[.6] transition-transform duration-500 hover:scale-[1.03]"
                    />
                  </figure>
                )),
              )}
            </div>
          </div>
        </section>

        {/* Nuestros barberos */}
        <section
          id="barberos"
          className="mx-auto max-w-6xl py-16 sm:py-24"
          aria-labelledby="eq-h"
        >
          <div className="px-4 sm:px-6">
            <SectionTitle
              id="eq-h"
              title="Nuestros barberos"
              text="Elegí con quién te atendés, o dejá que te toque el primero libre."
            />
          </div>
          {/* Celular: fotos apiladas que rotan cada 3 segundos. Compu: grilla de 3 */}
          <BarberStack barbers={barbers} book={book} />
          <div className="mt-10 hidden grid-cols-3 gap-4 px-6 md:grid">
            {barbers.map((b) => (
              <BarberCard key={b.id} b={b} book={book} />
            ))}
          </div>
        </section>

        {/* El local */}
        <section
          id="local"
          className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24"
          aria-labelledby="lc-h"
        >
          <div className="card grid grid-cols-1 overflow-hidden md:grid-cols-[auto_minmax(0,1fr)]">
            {/* La foto entra entera en la pantalla: en el celular por ancho, en la compu por alto */}
            <img
              src={LOCAL.src}
              alt={LOCAL.alt}
              loading="lazy"
              width="864"
              height="1152"
              className="block aspect-[3/4] max-h-[calc(100svh-5rem)] w-full bg-accent object-cover md:h-[min(calc(100svh-7rem),760px)] md:max-h-none md:w-auto"
            />
            <div className="p-6 sm:p-10 md:flex md:flex-col md:justify-center">
              <h2 id="lc-h" className="text-[38px] leading-none sm:text-[48px]">
                Te esperamos
              </h2>
              {config.texto_local && (
                <div className="mt-5 max-w-prose space-y-3 text-[16px] leading-relaxed text-ink2 sm:text-[17px]">
                  {String(config.texto_local)
                    .split(/\n\s*\n/)
                    .filter(Boolean)
                    .map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                </div>
              )}
              <dl className="mt-6 space-y-4 text-[16px]">
                <div>
                  <dt className="text-[14px] text-ink3">Dirección</dt>
                  <dd className="font-semibold">
                    {config.direccion}, {config.ciudad}
                  </dd>
                </div>
                <div>
                  <dt className="text-[14px] text-ink3">Horario</dt>
                  <dd className="font-semibold">{config.horario_texto}</dd>
                </div>
              </dl>
              <div className="mt-7 flex flex-wrap gap-2">
                <a
                  href={mapsUrl(config)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  Cómo llegar
                </a>
                {shopWa && (
                  <a
                    href={shopWa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                  >
                    <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
                    WhatsApp
                  </a>
                )}
                {ig && (
                  <a
                    href={ig.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                  >
                    <AtSign className="h-4 w-4" aria-hidden="true" />
                    {ig.handle}
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Cierre */}
        <section
          className="border-t border-line bg-sunk"
          aria-labelledby="cta-h"
        >
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 py-16 text-center sm:px-6 sm:py-20">
            <h2
              id="cta-h"
              className="text-[44px] leading-none [font-stretch:72%] sm:text-[72px]"
            >
              ¿Te toca el corte?
            </h2>
            <button
              type="button"
              className="btn btn-primary !min-h-[56px] px-8 text-[17px]"
              onClick={() => book()}
            >
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
              Sacar turno
            </button>
          </div>
        </section>
      </main>

      <footer className="bg-accent text-onAccent">
        <div className="mx-auto max-w-6xl px-4 pb-28 pt-12 sm:px-6 sm:pb-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <Wordmark name={config.nombre_negocio} size={48} tone="light" />
            <p className="text-[15px] text-onAccent/70 sm:text-right">
              {config.direccion}, {config.ciudad}
              <br />
              {config.horario_texto}
            </p>
          </div>
          <p className="mt-10 text-[13px] text-onAccent/50">
            Fotos de referencia:{" "}
            {CREDITS.map(([name, url], i) => (
              <span key={url}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline-offset-2 hover:underline"
                >
                  {name}
                </a>
                {i < CREDITS.length - 1 ? ", " : ""}
              </span>
            ))}{" "}
            en Unsplash.
          </p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-onAccent/65">
            <a href="#/terminos" className="underline underline-offset-4">
              Términos y condiciones
            </a>
            <a href="#/privacidad" className="underline underline-offset-4">
              Privacidad
            </a>
            <a
              href="#/equipo"
              className="inline-flex items-center gap-1 underline underline-offset-4"
            >
              Acceso del equipo
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>

      {/* Botón fijo en el celular, cuando la portada ya no se ve */}
      {scrolled && !wizard && !lookupOpen && (
        <div className="safe-bottom fade-in fixed inset-x-0 bottom-0 z-30 px-4 pt-3 sm:hidden">
          <button
            type="button"
            className="btn btn-primary w-full !min-h-[56px] text-[17px] shadow-[0_12px_30px_-10px_rgb(var(--accent)/0.55)]"
            onClick={() => book()}
          >
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            Sacar turno
          </button>
        </div>
      )}

      <MyBookings
        open={lookupOpen}
        onClose={() => setLookupOpen(false)}
        config={config}
        barbers={barbers}
        notify={notify}
        refresh={refresh}
        onReschedule={(b, phone) => {
          setLookupOpen(false);
          setWizard({ reschedule: { ...b, telefono: phone } });
        }}
      />
      <BookingWizard
        open={Boolean(wizard)}
        onClose={() => setWizard(null)}
        data={data}
        start={wizard?.start}
        reschedule={wizard?.reschedule}
        refresh={refresh}
      />
      <PaymentReturn onMyBookings={() => setLookupOpen(true)} />
      <Toast toast={toast} />
    </div>
  );
}

function SectionTitle({ id, title, text, dark = false }) {
  return (
    <div>
      <h2
        id={id}
        className={`text-[42px] leading-none [font-stretch:72%] sm:text-[64px] ${dark ? "text-onAccent" : ""}`}
      >
        {title}
      </h2>
      <span
        className="mt-4 block h-[3px] w-12 rounded-full bg-brand"
        aria-hidden="true"
      />
      <p
        className={`mt-4 max-w-md text-[17px] ${dark ? "text-onAccent/70" : "text-ink2"}`}
      >
        {text}
      </p>
    </div>
  );
}

/** "Mis turnos" en una ventana: buscar por nombre y apellido; cambiar o cancelar los reservados desde este celular. */
function MyBookings({
  open,
  onClose,
  config,
  barbers,
  onReschedule,
  notify,
  refresh,
}) {
  const [nombre, setNombre] = useState("");
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [toCancel, setToCancel] = useState(null);

  // Si este celular ya reservó, el nombre aparece escrito (sin abrir el teclado)
  useEffect(() => {
    if (!open || nombre) return;
    try {
      const saved = JSON.parse(localStorage.getItem(REMEMBER_KEY) || "null");
      if (saved?.nombre) setNombre(saved.nombre);
    } catch {
      /* sin almacenamiento */
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const search = async (e) => {
    e?.preventDefault();
    setErr("");
    if (!isFullName(nombre)) {
      setResult(null);
      setErr("Escribí tu nombre y apellido, como cuando reservaste.");
      return;
    }
    setBusy(true);
    const r = await api.lookupByName(nombre, myBookings());
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setResult(r.data);
  };

  const cancel = async () => {
    setBusy(true);
    const r = await api.cancel(toCancel.codigo, toCancel.telefono);
    setBusy(false);
    setToCancel(null);
    if (!r.ok) return setErr(r.error);
    notify("Turno cancelado. Gracias por avisar.");
    refresh();
    search();
  };

  const askWa = (b) =>
    waLink(
      config.telefono_whatsapp,
      `Hola! Soy ${cleanName(nombre)}. Quiero cambiar mi turno del ${fmtDayLong(b.fecha)} a las ${b.hora_inicio}.`,
    );

  return (
    <>
      <Sheet open={open && !toCancel} onClose={onClose} title="Mis turnos">
        <form onSubmit={search} className="space-y-3">
          <div>
            <label className="label" htmlFor="mt-n">
              Nombre y apellido
            </label>
            <input
              id="mt-n"
              className="field"
              placeholder="Como lo pusiste al reservar"
              autoComplete="name"
              enterKeyHint="search"
              maxLength={LIMITS.name}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary w-full"
            disabled={busy}
          >
            <Search className="h-5 w-5" aria-hidden="true" />
            Buscar mis turnos
          </button>
        </form>
        <div className="mt-3">
          <ErrorNote>{err}</ErrorNote>
        </div>
        {result && result.length === 0 && (
          <p className="rise mt-4 text-ink2">
            No hay turnos próximos con ese nombre.
          </p>
        )}
        {result && result.length > 0 && (
          <ul className="mt-4 space-y-3">
            {result.map((b, i) => {
              const pro = barbers.find((x) => x.id === b.barbero_id);
              const changeable = b.editable && canClientCancel(b, config);
              return (
                <li
                  key={`${b.fecha}${b.hora_inicio}${i}`}
                  className="rise overflow-hidden rounded-card bg-accent p-5 text-onAccent"
                  style={{ animationDelay: `${i * 90}ms` }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[15px] text-onAccent/75">
                        {fmtDayLong(b.fecha)}
                      </p>
                      <p className="num text-[44px] font-bold leading-none text-glow">
                        {b.hora_inicio}
                      </p>
                      <p className="mt-1 font-semibold">
                        {b.servicio_nombre}, con{" "}
                        {pro?.nombre.split(" ")[0] || "el equipo"}
                      </p>
                    </div>
                    <StatusPill estado={b.estado} />
                  </div>
                  {b.editable && b.sena_estado === "pendiente" && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm mt-4 w-full"
                      onClick={async () => {
                        const p = await api.startPayment(b.codigo, b.telefono);
                        if (p.ok && p.data?.url)
                          return window.location.assign(p.data.url);
                        if (!p.ok) return notify(p.error, "error");
                        notify("Seña pagada. Tu turno quedó confirmado.");
                        search();
                      }}
                    >
                      Pagar la seña de {formatARS(b.sena_monto)}
                    </button>
                  )}
                  {changeable ? (
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onReschedule(b, b.telefono)}
                      >
                        Cambiar horario
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setToCancel(b)}
                      >
                        Cancelar turno
                      </button>
                    </div>
                  ) : (
                    askWa(b) && (
                      <a
                        href={askWa(b)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm mt-4 w-full border border-onAccent/25 text-onAccent hover:bg-onAccent/10"
                      >
                        <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
                        Cambiarlo por WhatsApp
                      </a>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>
      <Sheet
        open={Boolean(toCancel)}
        onClose={() => setToCancel(null)}
        title="¿Cancelar el turno?"
        footer={
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setToCancel(null)}
              data-autofocus
            >
              No
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={cancel}
              disabled={busy}
            >
              Sí, cancelar
            </button>
          </div>
        }
      >
        <p className="text-ink2">El horario queda libre para otra persona.</p>
      </Sheet>
    </>
  );
}

const cleanName = (v) => String(v).trim().replace(/\s+/g, " ").slice(0, 60);

function BarberName({ nombre }) {
  const [first, ...rest] = String(nombre).trim().split(/\s+/);
  return (
    <h3 className="text-[28px] leading-[0.95] text-onAccent">
      <span className="block">{first}</span>
      {rest.length > 0 && <span className="block">{rest.join(" ")}</span>}
    </h3>
  );
}

function BarberCard({ b, book, lit = false, hidden = false }) {
  const foto = safePhoto(b.foto);
  return (
    <article
      className={`barber-card group relative h-full overflow-hidden rounded-card bg-accent ${lit ? "is-lit" : ""}`}
    >
      {foto ? (
        <img
          src={foto}
          alt={hidden ? "" : `${b.nombre}, barbero`}
          loading="lazy"
          draggable="false"
          className="barber-photo aspect-[3/4] w-full object-cover object-top"
        />
      ) : (
        <div className="flex aspect-[3/4] w-full items-center justify-center">
          <Avatar pro={b} size={120} />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-accent via-accent/70 to-transparent p-4 pt-16">
        <BarberName nombre={b.nombre} />
        <button
          type="button"
          tabIndex={hidden ? -1 : undefined}
          className="btn btn-primary btn-sm shrink-0"
          onClick={() => book({ barberId: b.id })}
          aria-label={`Reservar con ${b.nombre}`}
        >
          Reservar
        </button>
      </div>
    </article>
  );
}

// Fotos apiladas: la de arriba pasa al fondo cada 3 segundos; también se pasa deslizando con el dedo.
function BarberStack({ barbers, book }) {
  const n = barbers.length;
  const [top, setTop] = useState(0);
  const touch = useRef(null);
  const boxRef = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), {
      threshold: 0.4,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (
      n < 2 ||
      !visible ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return undefined;
    const t = setTimeout(() => setTop((i) => (i + 1) % n), 3000);
    return () => clearTimeout(t);
  }, [top, n, visible]);

  if (!n) return null;
  const go = (d) => setTop((i) => (i + d + n) % n);

  return (
    <div className="mt-10 md:hidden">
      <div
        ref={boxRef}
        className="relative mx-auto aspect-[3/4] w-[78vw] max-w-[340px] touch-pan-y select-none"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current == null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        }}
        aria-roledescription="carrusel"
        aria-label="Nuestros barberos"
      >
        {barbers.map((b, i) => {
          const p = (i - top + n) % n;
          return (
            <div
              key={b.id}
              className="stack-card absolute inset-0"
              style={{
                "--p": p,
                "--r": `${[0, -3, 3][p] ?? 0}deg`,
                zIndex: n - p,
                opacity: p > 2 ? 0 : 1,
                pointerEvents: p ? "none" : "auto",
              }}
              aria-hidden={p ? "true" : undefined}
            >
              <BarberCard b={b} book={book} lit={p === 0} hidden={p !== 0} />
            </div>
          );
        })}
      </div>
      {n > 1 && (
        <div className="mt-6 flex justify-center gap-1">
          {barbers.map((b, i) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setTop(i)}
              aria-label={`Ver a ${b.nombre}`}
              aria-current={i === top ? "true" : undefined}
              className="flex h-8 w-8 items-center justify-center rounded-full"
            >
              <span
                className={`block h-2 rounded-full transition-[background-color,transform] duration-300 ${i === top ? "w-2 scale-x-[2.5] bg-brand" : "w-2 bg-line2"}`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Al volver de Mercado Pago: cuenta cómo salió el pago de la seña. */
function PaymentReturn({ onMyBookings }) {
  const [state] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get("pago");
    return ["ok", "error", "pendiente"].includes(v) ? v : null;
  });
  const [open, setOpen] = useState(Boolean(state));
  useEffect(() => {
    if (!state) return;
    // Saca los datos del pago de la dirección (y que no se repita al recargar)
    const q = new URLSearchParams(window.location.search);
    [
      "pago",
      "c",
      "collection_id",
      "collection_status",
      "payment_id",
      "status",
      "external_reference",
      "payment_type",
      "merchant_order_id",
      "preference_id",
      "site_id",
      "processing_mode",
      "merchant_account_id",
    ].forEach((k) => q.delete(k));
    const rest = q.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${rest ? `?${rest}` : ""}#/`,
    );
  }, [state]);
  if (!state) return null;
  const text = {
    ok: [
      "¡Seña pagada!",
      "Tu turno quedó confirmado. Te mandamos un recordatorio por WhatsApp antes del turno.",
    ],
    pendiente: [
      "Estamos esperando el pago",
      "Cuando Mercado Pago lo apruebe, tu turno queda confirmado. Lo ves en Mis turnos.",
    ],
    error: [
      "El pago no se completó",
      "No se cobró nada. Tu turno queda guardado unos minutos: podés pagar la seña desde Mis turnos.",
    ],
  }[state];
  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title={text[0]}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setOpen(false)}
          >
            Listo
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setOpen(false);
              onMyBookings();
            }}
          >
            Mis turnos
          </button>
        </div>
      }
    >
      <p className="text-ink2">{text[1]}</p>
    </Sheet>
  );
}
