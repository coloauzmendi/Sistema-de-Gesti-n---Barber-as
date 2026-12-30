// Marca de cada local: sale del nombre que se carga en Editar. Sin DOM ni React, porque
// también lo usa middleware.js en el servidor.

const GENERICAS = new Set(
  "a al con de del e el en la las lo los mi tu y barber barberia barbershop centro estetica estudio peluqueria peluqueros salon shop studio".split(" "),
);
const base = (w) => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Una o dos letras para el emblema: "HairStyle Barbería" → HS, "Barbería Don Pepe" → DP. */
export function iniciales(nombre) {
  const words = String(nombre ?? "").normalize("NFC").match(/[\p{L}\p{N}]+/gu) || [];
  const propias = words.filter((w) => !GENERICAS.has(base(w)));
  const [first = "", second = ""] = propias.length ? propias : words;
  const camel = first.match(/^(\p{Lu})\p{Ll}+(\p{Lu})\p{Ll}/u);
  const letras = camel ? camel[1] + camel[2] : ([...first][0] || "") + ([...second][0] || "");
  return letras.toLocaleUpperCase("es-AR");
}

/** Ícono de la pestaña con las iniciales del local (mismo sello que BrandMark). */
export function iconoMarca(nombre) {
  const letras = iniciales(nombre);
  if (!letras) return "/icon.svg";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#181817"/><circle cx="32" cy="32" r="27.6" fill="none" stroke="#86D6AA" stroke-width="1.4"/><text x="32" y="41.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="27" fill="#F5F2EC">${letras}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const escapar = (t) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Pone el nombre del local en el HTML: es lo que leen WhatsApp, Instagram o Google al compartir el link. */
export function htmlConMarca(html, config, url) {
  const { origin, href } = new URL(url);
  const nombre = escapar(config.nombre_negocio);
  const ciudad = String(config.ciudad || "").split(",")[0].trim();
  const descripcion = escapar(
    [config.bajada, `Sacá tu turno online${ciudad ? ` en ${ciudad}` : ""}, en un minuto y sin llamar.`]
      .filter(Boolean)
      .join(" "),
  );
  const og = [
    ["og:type", "website"],
    ["og:locale", "es_AR"],
    ["og:site_name", nombre],
    ["og:title", `${nombre} · Sacá tu turno`],
    ["og:description", descripcion],
    ["og:url", escapar(href)],
    ["og:image", `${escapar(origin)}/og.jpg`],
    ["og:image:width", "1200"],
    ["og:image:height", "630"],
  ]
    .map(([p, c]) => `<meta property="${p}" content="${c}" />`)
    .join("\n    ");
  // Con funciones: un "$" en el nombre no se interpreta como patrón de reemplazo
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${nombre}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${descripcion}" />`)
    .replace("</head>", () => `  ${og}\n  </head>`);
}
