import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { Database, Json } from "./database.types.ts";
import { logger } from "./logger.ts";
import { writeInBackground } from "./write-in-background.ts";

type LogContext = { [key: string]: Json | undefined };

export function makeTrackError(
  source: string,
  admin: SupabaseClient<Database>,
): (message: string, context: LogContext) => void {
  return function trackError(message, context) {
    logger.error(source, message, context);
    writeInBackground(
      (signal) =>
        admin
          .rpc("log_event", {
            p_level: "error",
            p_source: source,
            p_message: message,
            p_context: context,
          })
          .abortSignal(signal),
      (error) => logger.error(source, "log_event RPC failed", { err: error.message }),
    );
  };
}
