import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { suiteAddress } from "../../../utils/suite-address";

export const SUPABASE_URL = suiteAddress("SUPABASE_URL");

const LOCAL_DEMO_SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(SUPABASE_URL);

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
