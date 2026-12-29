// Señas online con Mercado Pago (Supabase Edge Function).
//
// Tres usos:
//  1. La web pide pagar la seña de un turno (POST {accion:"crear", codigo, telefono}):
//     se busca el turno por código + WhatsApp y se arma el link de pago de Mercado Pago.
//  2. Mercado Pago avisa que hubo un pago (POST ?webhook=1): se verifica la firma, se
//     consulta el pago a Mercado Pago (nunca se confía en lo que dice el aviso) y, si está
//     aprobado y el monto alcanza, la seña queda pagada.
//  3. El cron (POST con x-cron-secret): devuelve por Mercado Pago las señas de turnos
//     cancelados a tiempo.
//
// Secretos (Edge Functions → Secrets, NUNCA en variables VITE_*):
//   MP_ACCESS_TOKEN      Access Token de PRODUCCIÓN de la cuenta de Mercado Pago del local
//   MP_WEBHOOK_SECRET    clave secreta de las notificaciones (Webhooks) de Mercado Pago
//   SITIO_URL            dirección de la web, ej. https://tulocal.vercel.app
//   CRON_SECRET          la misma clave del cron de recordatorios
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
// Se publica con --no-verify-jwt: Mercado Pago no manda token de Supabase.

import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string, fallback = "") => Deno.env.get(k) ?? fallback;
const MP = "https://api.mercadopago.com";
const sitio = env("SITIO_URL").replace(/\/+$/, "");
const enc = new TextEncoder();

function sameBytes(a: Uint8Array, b: Uint8Array) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
const same = (a: string, b: string) => sameBytes(enc.encode(a), enc.encode(b));

async function hmacHex(secret: string, text: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Firma de Mercado Pago: x-signature "ts=...,v1=..." sobre "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
async function firmaValida(req: Request, dataId: string) {
  const secret = env("MP_WEBHOOK_SECRET");
  const header = req.headers.get("x-signature") ?? "";
  const requestId = req.headers.get("x-request-id") ?? "";
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  // Avisos de más de 10 minutos se descartan (evita que se repita uno viejo)
  const ts = Number(parts.ts);
  const ms = ts > 1e12 ? ts : ts * 1000;
  if (!Number.isFinite(ms) || Math.abs(Date.now() - ms) > 10 * 60_000) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${parts.ts};`;
  return same(await hmacHex(secret, manifest), parts.v1.toLowerCase());
}

function cors(req: Request) {
  return {
    "Access-Control-Allow-Origin": sitio || req.headers.get("origin") || "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

const mp = (path: string, init: RequestInit = {}) =>
  fetch(`${MP}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env("MP_ACCESS_TOKEN")}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(10_000),
  });

Deno.serve(async (req) => {
  const headers = { ...cors(req), "Content-Type": "application/json" };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  if (!env("MP_ACCESS_TOKEN")) return json({ error: "Los pagos online no están configurados." }, 503);

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const url = new URL(req.url);

  // 2. Aviso de Mercado Pago
  if (url.searchParams.has("webhook")) {
    const dataId = url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "";
    const type = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "";
    if (type !== "payment" || !/^\d{1,30}$/.test(dataId)) return new Response("ok");
    if (!(await firmaValida(req, dataId))) return new Response("firma", { status: 401 });
    const res = await mp(`/v1/payments/${dataId}`);
    if (!res.ok) return new Response("reintentar", { status: 502 });
    const pago = await res.json();
    if (pago.status === "approved" && typeof pago.external_reference === "string") {
      await db.rpc("_sena_pagada", {
        p_turno_id: pago.external_reference.slice(0, 64),
        p_pago_id: String(pago.id),
        p_monto: Number(pago.transaction_amount) || 0,
      });
    }
    return new Response("ok");
  }

  // 3. Cron: devolver señas de turnos cancelados a tiempo
  if (req.headers.has("x-cron-secret")) {
    const secret = env("CRON_SECRET");
    if (secret.length < 32 || !same(req.headers.get("x-cron-secret") ?? "", secret)) {
      return json({ error: "No autorizado" }, 401);
    }
    let devueltas = 0;
    const { data } = await db.rpc("_senas_a_devolver");
    for (const s of (data ?? []) as { turno_id: string; pago_id: string }[]) {
      const r = await mp(`/v1/payments/${s.pago_id}/refunds`, {
        method: "POST",
        headers: { "X-Idempotency-Key": `devolver-${s.turno_id}` },
        body: "{}",
      }).catch(() => null);
      // Solo se marca devuelta cuando Mercado Pago confirma la devolución. Si la rechaza
      // (por ejemplo, sin saldo en la cuenta), queda pendiente y se reintenta en la
      // próxima pasada: la clave de idempotencia evita devolver dos veces.
      if (r?.ok) {
        await db.rpc("_sena_devuelta", { p_turno_id: s.turno_id });
        devueltas++;
      }
    }
    return json({ devueltas });
  }

  // 1. La web pide el link para pagar la seña
  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 2000) return json({ error: "Pedido inválido" }, 400);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Pedido inválido" }, 400);
  }
  if (body.accion !== "crear") return json({ error: "Pedido inválido" }, 400);
  const codigo = String(body.codigo ?? "").toUpperCase().slice(0, 8);
  const telefono = String(body.telefono ?? "").replace(/\D/g, "").slice(0, 13);
  // _sena_a_pagar usa el mismo límite de intentos que "Mis turnos"
  const { data: filas } = await db.rpc("_sena_a_pagar", { p_codigo: codigo, p_telefono: telefono });
  const t = (filas ?? [])[0] as
    | { turno_id: string; monto: number; servicio: string; negocio: string; vence: string }
    | undefined;
  if (!t) return json({ error: "Este turno ya no tiene una seña para pagar." }, 404);
  if (!sitio) return json({ error: "Falta configurar la dirección de la web." }, 503);

  const volver = (estado: string) => `${sitio}/?pago=${estado}&c=${codigo}#/`;
  const res = await mp("/checkout/preferences", {
    method: "POST",
    headers: { "X-Idempotency-Key": `pref-${t.turno_id}` },
    body: JSON.stringify({
      items: [
        {
          id: "sena",
          title: `Seña: ${t.servicio}, ${t.negocio}`.slice(0, 120),
          quantity: 1,
          currency_id: "ARS",
          unit_price: t.monto,
        },
      ],
      external_reference: t.turno_id,
      notification_url: `${env("SUPABASE_URL")}/functions/v1/pagos?webhook=1`,
      back_urls: { success: volver("ok"), failure: volver("error"), pending: volver("pendiente") },
      auto_return: "approved",
      expires: true,
      expiration_date_to: t.vence,
      // Sin pago en efectivo (Rapipago, Pago Fácil): tarda días y la seña vence en minutos
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }], installments: 1 },
      statement_descriptor: t.negocio.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 22) || "SENA",
    }),
  }).catch(() => null);
  if (!res?.ok) return json({ error: "Mercado Pago no respondió. Probá de nuevo en un rato." }, 502);
  const pref = await res.json();
  const link = String(pref.init_point ?? "");
  if (!/^https:\/\/(www\.)?mercadopago\.com(\.ar)?\//.test(link)) {
    return json({ error: "Mercado Pago no respondió. Probá de nuevo en un rato." }, 502);
  }
  return json({ url: link });
});
