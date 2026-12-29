import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

// Solo se acepta un proyecto HTTPS de Supabase: evita mandar sesiones a cualquier host.
const validUrl = Boolean(url && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url));

// ?demo en la dirección (por ejemplo tuweb.vercel.app/?demo) abre la demo con datos de
// ejemplo guardados solo en ese navegador, aunque el sitio tenga una base conectada.
export const demoRequested =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");

export const isSupabaseEnabled = Boolean(validUrl && anonKey && !demoRequested);
export const supabaseUrl = isSupabaseEnabled ? url.replace(/\/+$/, "") : "";

export const supabase = isSupabaseEnabled
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
    })
  : null;
