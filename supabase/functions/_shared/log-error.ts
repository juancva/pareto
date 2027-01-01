import type { Json } from "./database.types.ts";
import { logger } from "./logger.ts";
import { checkRateLimit } from "./rate-limit.ts";
import { sendAlert } from "./send-alert.ts";

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

export type LogContext = { [key: string]: Json | undefined };

export type LogError = (message: string, context: LogContext) => void;

export function makeLogError(source: string): LogError {
  return function logError(message, context) {
    logger.error(source, message, context);
    EdgeRuntime.waitUntil(sendAlert(source, message, context));
  };
}

export async function requireAlert(
  source: string,
  message: string,
  context: LogContext,
): Promise<void> {
  logger.error(source, message, context);
  const { error } = await sendAlert(source, message, context);
  if (error) throw new Error("PostHog did not take an alert", { cause: error });
}

export function logOncePerMinute(
  key: string,
  logError: LogError,
  message: string,
  context: LogContext,
): void {
  const oncePerMinute = { maxRequests: 1, windowSeconds: 60 };
  if (checkRateLimit(key, oncePerMinute).allowed) logError(message, context);
}

export function logUnverifiedWebhook(source: string, logError: LogError, reason: string): void {
  const key = `${source}:unverified:${reason}`;
  logOncePerMinute(key, logError, `webhook not verified: ${reason}`, { reason });
}
