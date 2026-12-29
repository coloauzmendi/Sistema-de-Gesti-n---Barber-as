// Accesos del equipo (Supabase Edge Function).
//
// Le permite al DUEÑO, desde el panel, darle a un barbero su usuario para entrar a la
// agenda, cambiarle la contraseña o quitarle el acceso. Crear usuarios necesita la clave
// service_role, que vive solo acá en el servidor: nunca llega al navegador.
//
// Seguridad:
//  - Se verifica el token de quien llama y que su perfil sea 'admin'.
//  - Un barbero solo puede tener un usuario, y un dueño nunca se modifica desde acá.
//  - Solo responde a la web del local (SITIO_URL), si está configurada.
//
// Secretos: SITIO_URL (opcional, ej. https://tulocal.vercel.app). SUPABASE_URL,
// SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.

import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string, fallback = "") => Deno.env.get(k) ?? fallback;
const sitio = env("SITIO_URL").replace(/\/+$/, "");

function cors(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": sitio || origin || "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const validPassword = (p: unknown) =>
  typeof p === "string" && p.length >= 10 && p.length <= 72 && /[a-zA-Z]/.test(p) && /\d/.test(p);

Deno.serve(async (req) => {
  const headers = { ...cors(req), "Content-Type": "application/json" };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  if (sitio && req.headers.get("origin") && req.headers.get("origin") !== sitio) {
    return json({ error: "No autorizado" }, 403);
  }

  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Volvé a entrar a la agenda." }, 401);

  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Quién llama, y que sea el dueño
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return json({ error: "Volvé a entrar a la agenda." }, 401);
  const { data: yo } = await admin.from("perfiles").select("rol").eq("id", who.user.id).single();
  if (yo?.rol !== "admin") return json({ error: "Solo el dueño puede manejar los accesos." }, 403);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 4000) return json({ error: "Pedido inválido" }, 400);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Pedido inválido" }, 400);
  }
  const accion = String(body.accion ?? "");
  const barberoId = String(body.barbero_id ?? "").slice(0, 64);

  const { data: barbero } = await admin.from("barberos").select("id, nombre").eq("id", barberoId).single();
  if (!barbero) return json({ error: "No encontramos ese barbero." }, 404);
  const { data: perfil } = await admin
    .from("perfiles")
    .select("id, rol")
    .eq("barbero_id", barbero.id)
    .eq("rol", "barbero")
    .maybeSingle();

  if (accion === "crear") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!EMAIL.test(email)) return json({ error: "Revisá el correo." }, 400);
    if (!validPassword(body.clave)) {
      return json({ error: "La contraseña tiene que tener al menos 10 caracteres, con letras y números." }, 400);
    }
    if (perfil) return json({ error: "Ese barbero ya tiene acceso." }, 409);
    const { data: nuevo, error } = await admin.auth.admin.createUser({
      email,
      password: body.clave as string,
      email_confirm: true,
    });
    if (error || !nuevo?.user) {
      const ya = /already|registered|exists/i.test(error?.message ?? "");
      return json({ error: ya ? "Ese correo ya tiene un usuario." : "No se pudo crear el acceso." }, ya ? 409 : 500);
    }
    const { error: pErr } = await admin.from("perfiles").insert({
      id: nuevo.user.id,
      nombre: barbero.nombre,
      rol: "barbero",
      barbero_id: barbero.id,
    });
    if (pErr) {
      await admin.auth.admin.deleteUser(nuevo.user.id);
      return json({ error: "No se pudo crear el acceso." }, 500);
    }
    return json({ ok: true, perfil: { id: nuevo.user.id, barbero_id: barbero.id, rol: "barbero" } });
  }

  if (!perfil) return json({ error: "Ese barbero todavía no tiene acceso." }, 404);

  if (accion === "clave") {
    if (!validPassword(body.clave)) {
      return json({ error: "La contraseña tiene que tener al menos 10 caracteres, con letras y números." }, 400);
    }
    const { error } = await admin.auth.admin.updateUserById(perfil.id, { password: body.clave as string });
    return error ? json({ error: "No se pudo cambiar la contraseña." }, 500) : json({ ok: true });
  }

  if (accion === "quitar") {
    // Borrar el usuario borra su perfil (on delete cascade) y cierra sus sesiones
    const { error } = await admin.auth.admin.deleteUser(perfil.id);
    return error ? json({ error: "No se pudo quitar el acceso." }, 500) : json({ ok: true });
  }

  return json({ error: "Acción desconocida" }, 400);
});
