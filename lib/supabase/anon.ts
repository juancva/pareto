import "server-only";

import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "@/types/database.types";

/**
 * Anon Supabase client for server-side use without cookies.
 * Use inside `unstable_cache` or any cached fetch where the request must not
 * depend on user session. Only call from server-only modules.
 */
export function createAnonServerClient() {
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
