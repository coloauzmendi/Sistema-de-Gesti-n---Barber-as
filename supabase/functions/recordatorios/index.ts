// Mensajes automáticos por WhatsApp (Supabase Edge Function).
//
// La llama un cron de la base cada 5 minutos (ver docs/RECORDATORIOS.md). En cada pasada:
//  1. Recordatorio de turno, con los botones "Voy" y "No puedo" (las respuestas
//     las recibe la función whatsapp).
//  2. Pedido de reseña en Google, 90 minutos después de cobrar.
//  3. Aviso al dueño por cada turno nuevo que se saca por la web.
//  4. Resumen de la semana al dueño, los lunes desde las 9.
//  5. Saludo de cumpleaños a los clientes, desde las 10.
//  6. Aviso al primero de la lista de espera por cada horario que se canceló.
//
// Secretos (se cargan con `supabase secrets set`, NUNCA en variables VITE_*):
//   CRON_SECRET          clave larga al azar que comparte con el cron
//   WHATSAPP_TOKEN       token permanente de la app de Meta (usuario del sistema)
//   WHATSAPP_PHONE_ID    id del número de WhatsApp Business del local
//   WHATSAPP_TEMPLATE    plantilla del recordatorio (por defecto: recordatorio_turno)
//   WHATSAPP_TEMPLATE_RESENA  plantilla del pedido de reseña (por defecto: pedido_resena)
//   WHATSAPP_TEMPLATE_AVISO    aviso al dueño de un turno nuevo (por defecto: aviso_turno_nuevo)
//   WHATSAPP_TEMPLATE_RESUMEN  resumen semanal al dueño (por defecto: resumen_semanal)
//   WHATSAPP_TEMPLATE_CUMPLE   saludo de cumpleaños (por defecto: saludo_cumple)
//   WHATSAPP_TEMPLATE_LIBERADO  aviso a la lista de espera (por defecto: turno_liberado)
//   SITIO_URL            dirección de la web, para el link del cumpleaños y de la lista de espera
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
type Nuevo = { telefono: string; cliente: string; servicio: string; fecha: string; hora: string; barbero: string };
type Resumen = { telefono: string; negocio: string; facturado: number; atendidos: number; no_vinieron: number; gastos: number };
type Espera = { espera_id: string; nombre: string; telefono: string; fecha: string; hora: string; negocio: string };
type Cumple = { telefono: string; nombre: string; negocio: string };

// Los parámetros de una plantilla no pueden tener saltos de línea ni ser larguísimos
const corto = (s: string) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
const pesos = (n: number) => "$ " + Math.round(Number(n) || 0).toLocaleString("es-AR");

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
  // Turnos que ya terminaron: quedan atendidos y cobrados solos (por si no hay pg_cron)
  await db.rpc("completar_turnos_pasados");

  // Horarios cancelados que siguen libres: se le ofrece al primero de la lista de espera.
  // Sin la dirección de la web el mensaje no sirve: no se toca la lista.
  let esperas = 0;
  if (env("SITIO_URL")) {
    const liberados = await db.rpc("_esperas_a_avisar");
    for (const e of (liberados.data ?? []) as Espera[]) {
      let ok = false;
      try {
        ok = await plantilla(e.telefono, env("WHATSAPP_TEMPLATE_LIBERADO", "turno_liberado"), [
          { type: "body", parameters: texto([primerNombre(e.nombre), e.fecha, e.hora, e.negocio, env("SITIO_URL")]) },
        ]);
      } catch {
        ok = false;
      }
      if (ok) esperas++;
      else await db.rpc("_espera_fallida", { p_espera_id: e.espera_id });
    }
  }

  // Pedidos de reseña (si el dueño los prendió en Editar). Si falla, no se reintenta:
  // mejor no pedir que pedir dos veces.
  let resenas = 0;
  const pedidos = await db.rpc("_resenas_a_pedir");
  for (const r of (pedidos.data ?? []) as Resena[]) {
    try {
      if (await pedirResena(r)) resenas++;
    } catch {
      /* sigue con el próximo */
    }
  }

  // Aviso al dueño por cada turno nuevo (si cargó su WhatsApp y lo dejó prendido)
  let avisos = 0;
  const nuevos = await db.rpc("_turnos_nuevos_dueno");
  for (const n of (nuevos.data ?? []) as Nuevo[]) {
    try {
      const ok = await plantilla(n.telefono, env("WHATSAPP_TEMPLATE_AVISO", "aviso_turno_nuevo"), [
        { type: "body", parameters: texto([corto(n.cliente), corto(n.servicio), n.fecha, n.hora, corto(n.barbero) || "el local"]) },
      ]);
      if (ok) avisos++;
    } catch {
      /* sigue */
    }
  }

  // Resumen de la semana pasada, una vez por semana
  const resumen = await db.rpc("_resumen_semanal");
  for (const r of (resumen.data ?? []) as Resumen[]) {
    try {
      await plantilla(r.telefono, env("WHATSAPP_TEMPLATE_RESUMEN", "resumen_semanal"), [
        { type: "body", parameters: texto([r.negocio, pesos(r.facturado), String(r.atendidos), String(r.no_vinieron), pesos(r.gastos)]) },
      ]);
    } catch {
      /* el lunes que viene sale el próximo */
    }
  }

  // Saludo de cumpleaños, una vez por año por cliente
  let cumples = 0;
  const hoy = await db.rpc("_cumples_de_hoy");
  for (const c of (hoy.data ?? []) as Cumple[]) {
    try {
      const ok = await plantilla(c.telefono, env("WHATSAPP_TEMPLATE_CUMPLE", "saludo_cumple"), [
        { type: "body", parameters: texto([primerNombre(c.nombre) || "¡Hola", c.negocio, env("SITIO_URL") || "nuestra web"]) },
      ]);
      if (ok) cumples++;
    } catch {
      /* sigue */
    }
  }

  // Sin datos de clientes en la respuesta ni en los registros
  return json({ enviados, fallidos, esperas, resenas, avisos, cumples });
});
