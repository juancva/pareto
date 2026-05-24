/**
 * Shared error tracking helper for storage Edge Functions.
 *
 * Combines structured console logging (logger) with DB persistence (log_event RPC)
 * so every error has both an immediate observable signal and a durable audit trail.
 * The RPC call is best-effort: failures are logged but never rethrown, so error
 * tracking can never cascade into the handler that called it.
 *
 * Usage:
 *   import { makeTrackError } from "../_shared/track-error.ts";
 *   const trackError = makeTrackError(SOURCE, adminSupabase);
 *   await trackError("something failed", { user_id, error: err.message });
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { Database } from "./database.types.ts";
import { logger } from "./logger.ts";

/**
 * Returns a trackError function bound to a specific source name and adminSupabase
 * client. Callers create this once at module level alongside createServiceClient().
 *
 * @param source  - Function name / source label (e.g. "storage-delete-file").
 * @param admin   - Service-role Supabase client (no auth state, log_event only).
 */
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
