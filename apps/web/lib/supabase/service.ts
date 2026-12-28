import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@repo/types";
import { env } from "@/lib/env";

export function createServiceClient() {
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
