import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  if (value.includes("your-project-ref")) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidAnonKey(value: string): boolean {
  if (!value) return false;
  if (value === "your-supabase-anon-key") return false;
  return value.length >= 20;
}

export const supabaseConfigStatus = {
  hasUrl: isValidHttpUrl(rawSupabaseUrl),
  hasAnonKey: isValidAnonKey(rawSupabaseAnonKey),
  missingVars: [
    ...(!isValidHttpUrl(rawSupabaseUrl) ? ["VITE_SUPABASE_URL"] : []),
    ...(!isValidAnonKey(rawSupabaseAnonKey) ? ["VITE_SUPABASE_ANON_KEY"] : []),
  ],
};

/**
 * True when both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured
 * with real values. Checked at app startup to show an Arabic setup guide
 * instead of crashing with an uncaught Supabase client error.
 */
export const isSupabaseConfigured: boolean =
  supabaseConfigStatus.hasUrl && supabaseConfigStatus.hasAnonKey;

const safeUrl = isSupabaseConfigured
  ? rawSupabaseUrl
  : "https://placeholder.supabase.co";
const safeAnonKey = isSupabaseConfigured
  ? rawSupabaseAnonKey
  : "placeholder-anon-key-not-configured";

export const supabase: SupabaseClient<Database> = createClient<Database>(
  safeUrl,
  safeAnonKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
