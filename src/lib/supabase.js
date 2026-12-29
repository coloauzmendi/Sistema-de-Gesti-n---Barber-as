import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

// Solo se acepta un proyecto HTTPS de Supabase: evita mandar sesiones a cualquier host.
const validUrl = Boolean(url && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url));

export const isSupabaseEnabled = Boolean(validUrl && anonKey);

export const supabase = isSupabaseEnabled
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce" },
    })
  : null;
