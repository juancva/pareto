/**
 * Service-role (admin) client for E2E setup/teardown (create + delete + list
 * users). Used by the auth E2E specs to provision and clean up RUN_ID users.
 *
 * Safety: the default key below is the well-known Supabase CLI LOCAL demo
 * service-role key (iss: supabase-demo). It is NOT a secret: it is identical in
 * every `supabase start` install and works ONLY against 127.0.0.1. To prevent a
 * misconfigured CI run from aiming destructive admin calls (deleteUser) at a
 * remote project, createAdminClient REFUSES the demo key unless SUPABASE_URL is
 * loopback. Set SUPABASE_SERVICE_ROLE_KEY explicitly for any non-local target.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";

const LOCAL_DEMO_SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(SUPABASE_URL);

/**
 * Build the admin client. Throws if asked to use the local demo key against a
 * non-local URL (a misconfiguration that would otherwise run admin mutations
 * against an unintended project).
 */
export function createAdminClient(): SupabaseClient {
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? (isLocal ? LOCAL_DEMO_SERVICE_ROLE_KEY : null);
  if (!key) {
    throw new Error(
      `Refusing the local demo service-role key against non-local SUPABASE_URL=${SUPABASE_URL}. ` +
        `Set SUPABASE_SERVICE_ROLE_KEY explicitly.`,
    );
  }
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
