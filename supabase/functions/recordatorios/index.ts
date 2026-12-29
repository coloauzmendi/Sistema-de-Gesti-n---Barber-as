// Mensajes automáticos por WhatsApp (Supabase Edge Function).
//
// La llama un cron de la base cada 5 minutos (ver docs/RECORDATORIOS.md). En cada pasada:
//  1. Recordatorio de turno, con los botones "Voy" y "No puedo" (las respuestas
//     las recibe la función whatsapp).
//  2. Pedido de reseña en Google, 90 minutos después de cobrar.
//
// Secretos (se cargan con `supabase secrets set`, NUNCA en variables VITE_*):
//   CRON_SECRET          clave larga al azar que comparte con el cron
//   WHATSAPP_TOKEN       token permanente de la app de Meta (usuario del sistema)
//   WHATSAPP_PHONE_ID    id del número de WhatsApp Business del local
//   WHATSAPP_TEMPLATE    plantilla del recordatorio (por defecto: recordatorio_turno)
//   WHATSAPP_TEMPLATE_RESENA  plantilla del pedido de reseña (por defecto: pedido_resena)
//   WHATSAPP_LANG        idioma de la plantilla (por defecto: es_AR)
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.

import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string, fallback = "") => Deno.env.get(k) ?? fallback;
const GRAPH = "https://graph.facebook.com/v21.0";

type Pendiente = {
  turno_id: string;
  nombre: string;
  telefono: string;
  hora: string;
  servicio: string;
  negocio: string;
  minutos: number;
};

// Comparación en tiempo constante: no deja adivinar la clave midiendo tiempos.
function sameSecret(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const cuando = (min: number) => (min >= 60 ? (min === 60 ? "en 1 hora" : `en ${min / 60} horas`) : `en ${min} minutos`);
const primerNombre = (n: string) => String(n).trim().split(/\s+/)[0].slice(0, 30);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Resena = { turno_id: string; nombre: string; telefono: string; negocio: string; link: string };

const texto = (values: string[]) => values.map((text) => ({ type: "text", text }));

async function plantilla(telefono: string, name: string, components: unknown[]) {
  // Solo números argentinos ya validados por la base (549 + 10 dígitos)
  if (!/^549\d{10}$/.test(telefono)) return false;
  const res = await fetch(`${GRAPH}/${env("WHATSAPP_PHONE_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: telefono,
      type: "template",
      template: { name, language: { code: env("WHATSAPP_LANG", "es_AR") }, components },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}

// Recordatorio con los dos botones de respuesta rápida. El payload lleva el id del turno;
// la función whatsapp igual verifica que quien responde sea el dueño de ese turno.
const enviar = (p: Pendiente) =>
  plantilla(p.telefono, env("WHATSAPP_TEMPLATE", "recordatorio_turno"), [
    { type: "body", parameters: texto([primerNombre(p.nombre), cuando(p.minutos), p.negocio, p.hora, p.servicio.toLowerCase()]) },
    { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: `voy:${p.turno_id}` }] },
    { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: `nopuedo:${p.turno_id}` }] },
  ]);

const pedirResena = (r: Resena) =>
  plantilla(r.telefono, env("WHATSAPP_TEMPLATE_RESENA", "pedido_resena"), [
    { type: "body", parameters: texto([primerNombre(r.nombre), r.negocio, r.link]) },
  ]);

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const secret = env("CRON_SECRET");
  if (secret.length < 32 || !sameSecret(req.headers.get("x-cron-secret") ?? "", secret)) {
    return json({ error: "No autorizado" }, 401);
  }
  if (!env("WHATSAPP_TOKEN") || !env("WHATSAPP_PHONE_ID")) return json({ error: "Falta configurar WhatsApp" }, 500);

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data, error } = await db.rpc("_recordatorios_a_enviar");
  if (error) return json({ error: "No se pudieron leer los turnos" }, 500);

  let enviados = 0;
  let fallidos = 0;
  for (const p of (data ?? []) as Pendiente[]) {
    let ok = false;
    try {
      ok = await enviar(p);
    } catch {
      ok = false;
    }
    if (ok) enviados++;
    else {
      fallidos++;
      await db.rpc("_recordatorio_fallido", { p_turno_id: p.turno_id });
    }
  }
  // Pedidos de reseña (si el dueño los prendió en Editar). Si falla, no se reintenta:
  // mejor no pedir que pedir dos veces.
  // Turnos que ya terminaron: quedan atendidos y cobrados solos (por si no hay pg_cron)
  await db.rpc("completar_turnos_pasados");

  let resenas = 0;
  const pedidos = await db.rpc("_resenas_a_pedir");
  for (const r of (pedidos.data ?? []) as Resena[]) {
    try {
      if (await pedirResena(r)) resenas++;
    } catch {
      /* sigue con el próximo */
    }
  }

  // Sin datos de clientes en la respuesta ni en los registros
  return json({ enviados, fallidos, resenas });
});
