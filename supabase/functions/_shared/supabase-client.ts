/**
 * Supabase client factories for Deno Edge Functions.
 * Service client bypasses RLS. Auth client inherits caller's JWT.
 *
 * Why typed: the `log_error` -> `log_event` typo (db-review Wave 2) shipped to
 * production because `createClient(...)` without `<Database>` widens .rpc() to
 * accept any string literal. Typing the factory turns RPC name typos and
 * signature drift into compile errors. Ref: post-merge architecture-reviewer S3.
 *
 * Type source: database.types.ts is copied here from packages/types/src/ by
 * `pnpm supabase:gen:types`. Deno EF runtime cannot import from the monorepo
 * workspace directly, so the file is duplicated and kept in sync by that
 * script. Never edit this file's database.types.ts copy by hand.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { Database } from "./database.types.ts";

// Validate required env vars at module load time so the function fails fast on
// cold start instead of blowing up mid-request with a cryptic null-deref.
// Using non-null assertions (!!) on Deno.env.get() hides missing-config bugs
// until the first request and produces errors that point to the supabase-js
// internals rather than the misconfigured env. See db-review Wave A commit 2.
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

/** Service-role client for admin operations (logging, bypassing RLS). */
export function createServiceClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
}

/** Auth client that inherits the caller's JWT for RLS-aware queries. */
export function createAuthClient(authHeader: string): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
}
