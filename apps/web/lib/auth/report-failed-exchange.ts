import "server-only";

import type { AuthError } from "@supabase/supabase-js";
import { toAppError } from "@repo/db/errors";
import { isOutage } from "../../../../supabase/functions/_shared/is-outage.ts";
import { logVisitorError } from "@/lib/logging/log-visitor-error";

export function reportFailedExchange(
  requestHeaders: Headers,
  source: string,
  error: AuthError,
  context: Record<string, unknown>,
): "unavailable" | "rate-limited" | "refused" {
  const outage = isOutage(error);
  void logVisitorError(requestHeaders, source, error.message, context, { alert: outage });
  if (outage) return "unavailable";
  return toAppError(error).code === "rate_limited" ? "rate-limited" : "refused";
}
