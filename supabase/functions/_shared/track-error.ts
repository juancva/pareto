import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { Database, Json } from "./database.types.ts";
import { logger } from "./logger.ts";

type LogContext = { [key: string]: Json | undefined };

export function makeTrackError(
  source: string,
  admin: SupabaseClient<Database>,
): (message: string, context: LogContext) => Promise<void> {
  return async function trackError(message: string, context: LogContext): Promise<void> {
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
