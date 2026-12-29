// Clientes: cuántos hay, quiénes vienen más y quiénes gastan más.
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { WhatsAppIcon } from "../ui.jsx";
import { formatARS } from "../../lib/booking.js";
import { waLink } from "../../lib/links.js";
import { useStaff } from "./context.js";

const FILTERS = [
  ["todos", "Todos"],
  ["vienen", "Los que más vienen"],
  ["gastan", "Los que más gastan"],
];

// Los tres primeros de cada lista, en verde: más fuerte el primero.
const PODIUM = ["bg-free/[0.30]", "bg-free/[0.19]", "bg-free/[0.10]"];

const norm = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const ago = (d) =>
  d === null
    ? ""
    : d === 0
      ? "Hoy"
      : d === 1
        ? "Ayer"
        : d < 60
          ? `Hace ${d} días`
          : `Hace ${Math.round(d / 30)} meses`;

export default function Clients() {
  const s = useStaff();
  const [filter, setFilter] = useState("todos");
  const [q, setQ] = useState("");
  const month = s.today.slice(0, 7);

  const all = useMemo(() => {
    const firstVisit = {};
    s.bookings.forEach((b) => {
      if (b.estado !== "completado" || !b.cliente_telefono) return;
      if (
        !firstVisit[b.cliente_telefono] ||
        b.fecha < firstVisit[b.cliente_telefono]
      )
        firstVisit[b.cliente_telefono] = b.fecha;
    });
    return s.clients
      .filter((c) => c.visitas > 0)
      .map((c) => ({ ...c, primera: firstVisit[c.telefono] || null }));
  }, [s.clients, s.bookings]);

  const kpi = {
    total: all.length,
    mes: all.filter((c) => c.ultima?.startsWith(month)).length,
    nuevos: all.filter((c) => c.primera?.startsWith(month)).length,
  };

  const list = useMemo(() => {
    const byVisits = (a, b) => b.visitas - a.visitas || b.gastado - a.gastado;
    const bySpent = (a, b) => b.gastado - a.gastado || b.visitas - a.visitas;
    // El podio verde: los 3 que más vienen (o los que más gastan, en esa lista). La búsqueda no lo cambia.
    const rank = new Map(
      [...all]
        .sort(filter === "gastan" ? bySpent : byVisits)
        .map((c, i) => [c.telefono, i]),
    );
    const order = filter === "gastan" ? bySpent : byVisits;
    const sorted = [...all].sort(order);
    const shown = q.trim()
      ? sorted.filter((c) => norm(c.nombre).includes(norm(q.trim())))
      : sorted;
    return shown.map((c) => ({ ...c, rank: rank.get(c.telefono) }));
  }, [all, filter, q]);

  return (
    <section aria-labelledby="cl-h" className="space-y-5">
      <h1 id="cl-h" className="text-[34px] leading-none">
        Clientes
      </h1>

      <div className="grid grid-cols-3 gap-3">
        <Kpi
          label="Clientes totales"
          value={kpi.total}
          sub="Vinieron alguna vez al local"
        />
        <Kpi label="Este mes" value={kpi.mes} sub="Vinieron en el mes" />
        <Kpi
          label="Nuevos este mes"
          value={kpi.nuevos}
          sub="Vinieron por primera vez"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          role="group"
          aria-label="Ordenar"
        >
          {FILTERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="chip shrink-0"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="relative ml-auto w-full sm:w-64">
          <span className="sr-only">Buscar cliente</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3"
            aria-hidden="true"
          />
          <input
            className="field !min-h-11 !py-2 !pl-9"
            placeholder="Buscar por nombre"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={60}
          />
        </label>
      </div>

      {list.length ? (
        <div className="card overflow-hidden">
          <table className="w-full text-left text-[15px]">
            <thead className="border-b border-line text-[13px] text-ink3">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Cliente</th>
                <th className="px-3 py-2.5 text-right font-semibold">
                  Visitas
                </th>
                <th className="px-3 py-2.5 text-right font-semibold">Gastó</th>
                <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">
                  Última vez
                </th>
                <th className="px-4 py-2.5">
                  <span className="sr-only">Escribir</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.slice(0, 300).map((c) => {
                const wa = waLink(
                  c.telefono,
                  `Hola ${String(c.nombre).split(" ")[0]}! Te escribimos de ${s.config.nombre_negocio}.`,
                );
                return (
                  <tr
                    key={c.telefono}
                    className={PODIUM[c.rank] || "hover:bg-paper"}
                  >
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2 font-semibold">
                        {c.rank < 3 && (
                          <span className="num w-5 shrink-0 text-[14px] text-brand">
                            {c.rank + 1}
                          </span>
                        )}
                        <span className="truncate">{c.nombre}</span>
                      </span>
                      <span className="block text-[13px] text-ink3 sm:hidden">
                        {ago(c.diasSinVenir)}
                      </span>
                    </td>
                    <td className="num px-3 py-3 text-right">{c.visitas}</td>
                    <td className="num px-3 py-3 text-right font-semibold">
                      {formatARS(c.gastado)}
                    </td>
                    <td className="hidden px-3 py-3 text-ink2 sm:table-cell">
                      {ago(c.diasSinVenir)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-primary btn-sm"
                          aria-label={`Escribirle a ${c.nombre}`}
                        >
                          <WhatsAppIcon
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                          <span className="hidden sm:inline">Escribir</span>
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="card p-5 text-[15px] text-ink3">
          {q
            ? "No hay clientes con ese nombre."
            : "Todavía no vino ningún cliente."}
        </p>
      )}
    </section>
  );
}

function Kpi({ label, value, sub }) {
  return (
    <div className="card p-4">
      <p className="text-[14px] text-ink3">{label}</p>
      <p className="num mt-1 text-[30px] font-bold leading-none">{value}</p>
      <p className="mt-2 text-[13px] text-ink3">{sub}</p>
    </div>
  );
}
