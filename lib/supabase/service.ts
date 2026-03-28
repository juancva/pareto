import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { env } from "@/lib/env";

/**
 * Service-role Supabase client — server-only, bypasses RLS.
 * Only for server-side operations that require service_role (logging RPCs, admin tasks).
 * NEVER expose to browser or client components.
 */
export function createServiceClient() {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for service client");
  }

  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, serviceKey);
}
