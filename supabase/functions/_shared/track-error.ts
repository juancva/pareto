import type { SupabaseClient } from "npm:@supabase/supabase-js@2.121.0";
import type { Database, Json } from "./database.types.ts";
import { logger } from "./logger.ts";
import { checkRateLimit } from "./rate-limit.ts";
import { redacted } from "./redact.ts";
import { sendAlert } from "./send-alert.ts";
import { writeInBackground } from "./write-in-background.ts";

export type LogContext = { [key: string]: Json | undefined };

type TrackError = (message: string, context: LogContext) => void;

export function makeTrackError(source: string, admin: SupabaseClient<Database>): TrackError {
  return function trackError(message, context) {
    logger.error(source, message, context);
    writeInBackground(
      (signal) =>
        admin
          .rpc("log_event", {
            p_level: "error",
            p_source: source,
            p_message: redacted(message),
            p_context: redacted(context),
          })
          .abortSignal(signal),
      (error) => logger.error(source, "log_event RPC failed", { err: error.message }),
    );
    writeInBackground(
      () => sendAlert(source, redacted(message)),
      (error) => logger.error(source, "PostHog alert failed", { err: error.message }),
    );
  };
}

export function makeRequireAlert(source: string) {
  return async function requireAlert(message: string, context: LogContext): Promise<void> {
    logger.error(source, message, context);
    const { error } = await sendAlert(source, redacted(message));
    if (error) throw new Error("PostHog did not take an alert", { cause: error });
  };
}

export function trackOncePerMinute(
  key: string,
  trackError: TrackError,
  message: string,
  context: LogContext,
): void {
  const oncePerMinute = { maxRequests: 1, windowSeconds: 60 };
  if (checkRateLimit(key, oncePerMinute).allowed) trackError(message, context);
}

export function trackUnverifiedWebhook(
  source: string,
  trackError: TrackError,
  reason: string,
): void {
  const key = `${source}:unverified:${reason}`;
  trackOncePerMinute(key, trackError, `webhook not verified: ${reason}`, { reason });
}
