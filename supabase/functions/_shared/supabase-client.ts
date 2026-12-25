import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { Database } from "./database.types.ts";

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        "Ensure it is set in supabase/functions/.env (local) or via `supabase secrets set` (remote).",
    );
  }
  return value;
}

const SUPABASE_URL = requireEnv("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const SUPABASE_ANON_KEY = requireEnv("SUPABASE_ANON_KEY");

const ONE_REQUEST = { autoRefreshToken: false, persistSession: false };

export function createServiceClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: ONE_REQUEST });
}

export function createAuthClient(authHeader: string): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: ONE_REQUEST,
    global: { headers: { Authorization: authHeader } },
  });
}
