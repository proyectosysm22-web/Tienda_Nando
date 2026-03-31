import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

declare global {
  // Cache del cliente en dev para evitar multiples instancias con hot reload.
  var __supabaseClient__: SupabaseClient | undefined;
}

export function getSupabaseClient(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en el entorno.",
    );
  }

  if (typeof window !== "undefined" && globalThis.__supabaseClient__) {
    return globalThis.__supabaseClient__;
  }

  const client = createClient(supabaseUrl, supabaseAnonKey);

  if (typeof window !== "undefined") {
    globalThis.__supabaseClient__ = client;
  }

  return client;
}

export function hasSupabaseClientEnv() {
  return Boolean(supabaseUrl && supabaseAnonKey);
}
