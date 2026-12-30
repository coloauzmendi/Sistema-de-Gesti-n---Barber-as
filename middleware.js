// Vista previa del link (WhatsApp, Instagram, Google): esos servicios leen el HTML sin
// ejecutar JavaScript, así que acá se les entrega con el nombre del local puesto.
// Las personas reciben la página estática de siempre, sin demora. Si algo falla, también.
import { INITIAL_CONFIG } from "./src/data/seed.js";
import { htmlConMarca } from "./src/lib/marca.js";

export const config = { matcher: "/" };

const LECTORES =
  /bot|crawl|spider|whatsapp|facebookexternalhit|facebookcatalog|meta-external|telegram|slack|discord|skype|pinterest|embedly|preview/i;

async function datosDelLocal(url) {
  const base = process.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  // Igual que la web: con ?demo o sin base conectada se ve el local de ejemplo
  if (url.searchParams.has("demo") || !base || !key) return INITIAL_CONFIG;
  const r = await fetch(`${base}/rest/v1/rpc/publico_agenda`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(3000),
  });
  if (!r.ok) throw new Error(`publico_agenda ${r.status}`);
  return (await r.json()).config;
}

export default async function middleware(request) {
  if (!LECTORES.test(request.headers.get("user-agent") || "")) return undefined;
  try {
    const url = new URL(request.url);
    const [local, pagina] = await Promise.all([
      datosDelLocal(url),
      fetch(new URL("/index.html", url), { signal: AbortSignal.timeout(3000) }),
    ]);
    if (!pagina.ok || !local?.nombre_negocio) return undefined;
    // Sin parámetros ajenos (fbclid, utm) en la dirección que se muestra
    const limpia = url.origin + (url.searchParams.has("demo") ? "/?demo" : "/");
    return new Response(htmlConMarca(await pagina.text(), local, limpia), {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
    });
  } catch (e) {
    console.error("Vista previa:", e.message);
    return undefined;
  }
}
