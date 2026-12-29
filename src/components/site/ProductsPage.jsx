import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { formatARS } from "../../lib/booking.js";
import { messages, waLink } from "../../lib/links.js";
import { safePhoto, Wordmark, WhatsAppIcon } from "../ui.jsx";

/** Todos los productos que vende el local. Se piden por WhatsApp y se retiran en el local. */
export default function ProductsPage({ data }) {
  const { config, productos = [] } = data;
  useEffect(() => {
    document.title = `Productos, ${config.nombre_negocio}`;
  }, [config.nombre_negocio]);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <a
            href="#/"
            className="min-w-0"
            aria-label={`${config.nombre_negocio}, inicio`}
          >
            <Wordmark name={config.nombre_negocio} size={40} tone="dark" />
          </a>
          <a href="#/" className="btn btn-ghost btn-sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 sm:pt-16">
        <h1 className="text-[46px] leading-none [font-stretch:72%] sm:text-[72px]">
          Productos
        </h1>
        <span
          className="mt-4 block h-[3px] w-12 rounded-full bg-brand"
          aria-hidden="true"
        />
        <p className="mt-4 max-w-md text-[17px] text-ink2">
          Los mismos que usamos en el sillón. Pedilo por WhatsApp y te lo
          guardamos para que lo retires en el local.
        </p>

        {productos.length ? (
          <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {productos.map((p, i) => {
              const foto = safePhoto(p.foto);
              const wa =
                p.hay_stock &&
                waLink(
                  config.telefono_whatsapp,
                  messages.wantProduct(p, config),
                );
              return (
                <li
                  key={p.id}
                  className="arrive card flex min-w-0 flex-col overflow-hidden"
                  style={{ animationDelay: `${i * 90}ms` }}
                >
                  <div className="relative aspect-square bg-sunk">
                    {foto && (
                      <img
                        src={foto}
                        alt={p.nombre}
                        loading="lazy"
                        className={`h-full w-full object-cover ${p.hay_stock ? "" : "grayscale"}`}
                      />
                    )}
                    {!p.hay_stock && (
                      <span className="absolute left-2 top-2 rounded-full bg-accent px-2.5 py-1 text-[12px] font-semibold text-onAccent">
                        Sin stock
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-3 sm:p-4">
                    <h2 className="text-[19px] leading-tight sm:text-[22px]">
                      {p.nombre}
                    </h2>
                    {p.descripcion && (
                      <p className="mt-1 text-[14px] leading-snug text-ink3">
                        {p.descripcion}
                      </p>
                    )}
                    <p className="num mt-auto pt-3 text-[22px] font-bold">
                      {formatARS(p.precio)}
                    </p>
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-sm mt-3 w-full"
                      >
                        <WhatsAppIcon className="h-4 w-4" aria-hidden="true" />
                        Lo quiero
                      </a>
                    ) : (
                      <span className="btn btn-ghost btn-sm mt-3 w-full cursor-default opacity-60">
                        Sin stock
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-10 text-ink2">
            Por ahora no hay productos a la venta.
          </p>
        )}
      </main>
    </div>
  );
}
