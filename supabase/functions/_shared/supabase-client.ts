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

/** Service-role client for admin operations (logging, bypassing RLS). */
export function createServiceClient(): SupabaseClient<Database> {
  return createClient<Database>(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

/** Auth client that inherits the caller's JWT for RLS-aware queries. */
export function createAuthClient(authHeader: string): SupabaseClient<Database> {
  return createClient<Database>(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: { headers: { Authorization: authHeader } },
    },
  );
}
