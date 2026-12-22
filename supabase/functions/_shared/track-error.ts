import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { Database } from "./database.types.ts";
import { logger } from "./logger.ts";

export function makeTrackError(
  source: string,
  admin: SupabaseClient<Database>,
): (message: string, context: Record<string, unknown>) => Promise<void> {
  return async function trackError(
    message: string,
    context: Record<string, unknown>,
  ): Promise<void> {
    logger.error(source, message, context);
    try {
      await admin.rpc("log_event", {
        p_level: "error",
        p_source: source,
        p_message: message,
        p_context: context,
      });
    } catch (err) {
      logger.error(source, "log_event RPC failed", { err: String(err) });
    }
  };
}
