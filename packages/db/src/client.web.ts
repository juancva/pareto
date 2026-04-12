/**
 * Web Supabase client for Blueprint.
 *
 * Uses @supabase/ssr createBrowserClient (cookie-based session for Next.js).
 * Reads env vars directly from process.env — validation is handled by
 * @t3-oss/env-nextjs in apps/web/lib/env.ts.
 */

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@blueprint/types/database";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "[blueprint/db] Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  }

  return createBrowserClient<Database>(url, key);
}
