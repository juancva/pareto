import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@repo/types";
import { env } from "@/lib/env";

export function createServiceClient() {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for service client");
  }

  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, serviceKey);
}
