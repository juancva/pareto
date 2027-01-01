import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.121.0";
import type { Database } from "./database.types.ts";
import { isRecord } from "./is-record.ts";
import { timingSafeEqual } from "./timing-safe-equal.ts";

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        "Supabase sets it: restart the local functions, or check Settings > API Keys of the hosted project.",
    );
  }
  return value;
}

function requireKeys(name: string): { current: string; all: string[] } {
  const keys: unknown = JSON.parse(requireEnv(name));
  const named = isRecord(keys) ? keys : {};
  const all = Object.values(named).filter((key) => typeof key === "string");
  const current = typeof named.default === "string" ? named.default : all[0];
  if (!current || all.some((key) => !key.trim())) {
    throw new Error(`${name} has no key or a blank one. Check Settings > API Keys.`);
  }
  return { current, all };
}

const SUPABASE_URL = requireEnv("SUPABASE_URL");
const SECRET_KEYS = requireKeys("SUPABASE_SECRET_KEYS");
const PUBLISHABLE_KEYS = requireKeys("SUPABASE_PUBLISHABLE_KEYS");

const ONE_REQUEST = { autoRefreshToken: false, persistSession: false };

export function createServiceClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SECRET_KEYS.current, { auth: ONE_REQUEST });
}

export function createAuthClient(authHeader: string): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, PUBLISHABLE_KEYS.current, {
    auth: ONE_REQUEST,
    global: { headers: { Authorization: authHeader } },
  });
}

export function hasSecretKey(req: Request): boolean {
  const provided = req.headers.get("apikey") ?? "";
  return SECRET_KEYS.all.some((key) => timingSafeEqual(provided, key));
}
