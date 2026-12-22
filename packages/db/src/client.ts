import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@repo/types/database";

function readSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "[pareto/db] Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  }

  return { url, key };
}

export function createClient() {
  const { url, key } = readSupabaseEnv();
  return createBrowserClient<Database>(url, key);
}

export function forgetRealtimeUser({ realtime }: ReturnType<typeof createClient>): void {
  void realtime.setAuth(readSupabaseEnv().key);
}
