/**
 * Supabase client factories for Deno Edge Functions.
 * Service client bypasses RLS. Auth client inherits caller's JWT.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

/** Service-role client for admin operations (logging, bypassing RLS). */
export function createServiceClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

/** Auth client that inherits the caller's JWT for RLS-aware queries. */
export function createAuthClient(authHeader: string): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
}
