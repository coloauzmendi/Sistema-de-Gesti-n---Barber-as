// Respuestas del cliente a los botones del recordatorio (Supabase Edge Function).
//
// Meta llama a esta función (webhook) cuando el cliente toca "Voy" o "No puedo".
//  - "Voy": el turno queda confirmado y en el panel se ve "Viene".
//  - "No puedo": el turno se cancela, el horario queda libre y se le avisa al primero
//    de la lista de espera de ese día con la plantilla turno_liberado.
//
// Secretos (con `supabase secrets set`, nunca en variables VITE_*):
//   WHATSAPP_VERIFY_TOKEN   clave al azar que se pega también en la configuración del webhook en Meta
//   WHATSAPP_APP_SECRET     "clave secreta de la app" de Meta: con ella se verifica cada llamado
//   WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_LANG   los mismos de la función recordatorios
//   WHATSAPP_TEMPLATE_LIBERADO   plantilla para la lista de espera (por defecto: turno_liberado)
//   SITIO_URL               dirección de la web de reservas, para el link del mensaje

import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string, fallback = "") => Deno.env.get(k) ?? fallback;
const GRAPH = "https://graph.facebook.com/v21.0";
const MAX_BODY = 256 * 1024;

const enc = new TextEncoder();

function sameBytes(a: Uint8Array, b: Uint8Array) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

// Meta firma cada llamado con HMAC-SHA256 del cuerpo y la clave secreta de la app.
async function firmaValida(raw: Uint8Array, header: string | null) {
  const secret = env("WHATSAPP_APP_SECRET");
  if (!secret || !header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, raw));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  return sameBytes(enc.encode(hex), enc.encode(header.slice(7).toLowerCase()));
}

// WhatsApp a veces informa los celulares argentinos sin el 9 (54 341...). La base los guarda con 549.
function normalizarAR(waId: string) {
  const d = String(waId).replace(/\D/g, "");
  if (/^549\d{10}$/.test(d)) return d;
  if (/^54\d{10}$/.test(d)) return `549${d.slice(2)}`;
  return null;
}

async function enviar(to: string, payload: Record<string, unknown>) {
  if (!/^549\d{10}$/.test(to)) return;
  await fetch(`${GRAPH}/${env("WHATSAPP_PHONE_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, ...payload }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {});
}

// El cliente acaba de escribir, así que se le puede contestar con texto libre.
const contestar = (to: string, body: string) => enviar(to, { type: "text", text: { body } });

const ok = () => new Response("ok", { status: 200 });

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // Verificación inicial del webhook (Meta manda un GET una sola vez)
  if (req.method === "GET") {
    const token = env("WHATSAPP_VERIFY_TOKEN");
    const challenge = url.searchParams.get("hub.challenge") ?? "";
    if (token.length >= 16 && url.searchParams.get("hub.mode") === "subscribe" && sameBytes(enc.encode(url.searchParams.get("hub.verify_token") ?? ""), enc.encode(token)) && /^\d{1,32}$/.test(challenge)) {
      return new Response(challenge, { status: 200 });
    }
    return new Response("No autorizado", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Método no permitido", { status: 405 });

  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.length > MAX_BODY) return new Response("Muy grande", { status: 413 });
  if (!(await firmaValida(raw, req.headers.get("x-hub-signature-256")))) return new Response("No autorizado", { status: 401 });

  let body: any;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return ok();
  }

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const sitio = /^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9\/#._-]*)?$/.test(env("SITIO_URL")) ? env("SITIO_URL") : "";

  for (const entry of body?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const msg of change?.value?.messages ?? []) {
        // Respuesta a un botón de plantilla: type "button" con su payload
        const payload: string = msg?.type === "button" ? String(msg?.button?.payload ?? "") : "";
        const m = /^(voy|nopuedo):([A-Za-z0-9-]{4,64})$/.exec(payload);
        const tel = normalizarAR(msg?.from ?? "");
        if (!m || !tel) continue;

        const { data } = await db.rpc("_responder_recordatorio", {
          p_turno_id: m[2],
          p_telefono: tel,
          p_respuesta: m[1] === "voy" ? "voy" : "no_puede",
        });
        if (!data?.ok) continue;

        if (data.respuesta === "voy") {
          await contestar(tel, `¡Genial! Te esperamos en ${data.negocio}.`);
        } else {
          await contestar(tel, "Listo, liberamos el horario. ¡Gracias por avisar! Cuando quieras, sacás otro turno desde la web.");
          const e = data.espera;
          if (e && sitio) {
            await enviar(e.telefono, {
              type: "template",
              template: {
                name: env("WHATSAPP_TEMPLATE_LIBERADO", "turno_liberado"),
                language: { code: env("WHATSAPP_LANG", "es_AR") },
                components: [
                  {
                    type: "body",
                    parameters: [String(e.nombre).split(" ")[0], e.fecha, e.hora, data.negocio, sitio].map((text) => ({ type: "text", text })),
                  },
                ],
              },
            });
          }
        }
      }
    }
  }
  // Siempre 200 para que Meta no reintente; sin datos de clientes en la respuesta
  return ok();
});
