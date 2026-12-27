import type { SupabaseClient } from "@supabase/supabase-js";

const WELCOME_TIMEOUT_MS = 3_000;

export async function requestWelcomeEmail(
  supabase: Pick<SupabaseClient, "functions">,
): Promise<{ error: Error | null }> {
  return supabase.functions.invoke("send-welcome-email", { timeout: WELCOME_TIMEOUT_MS });
}
