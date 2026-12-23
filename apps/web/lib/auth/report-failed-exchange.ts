import "server-only";

import type { AuthError } from "@supabase/supabase-js";
import { toAppError } from "@repo/db/errors";
import { isOutage } from "@/lib/auth/is-outage";
import { logError } from "@/lib/logging";
import { logVisitorError } from "@/lib/logging/log-visitor-error";

export function reportFailedExchange(
  requestHeaders: Headers,
  source: string,
  error: AuthError,
  context: Record<string, unknown>,
): "unavailable" | "rate-limited" | "refused" {
  if (isOutage(error)) {
    void logError(source, error.message, context, { alert: true });
    return "unavailable";
  }
  void logVisitorError(requestHeaders, source, error.message, context);
  return toAppError(error).code === "rate_limited" ? "rate-limited" : "refused";
}
