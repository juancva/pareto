import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@repo/types/database";

const HTTP_ON_THIS_MACHINE = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/;

export const sessionCookieOptions = {
  secure: !HTTP_ON_THIS_MACHINE.test(process.env.NEXT_PUBLIC_SITE_URL ?? ""),
};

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
  return createBrowserClient<Database>(url, key, { cookieOptions: sessionCookieOptions });
}

export function forgetRealtimeUser({ realtime }: ReturnType<typeof createClient>): void {
  void realtime.setAuth(readSupabaseEnv().key);
}
