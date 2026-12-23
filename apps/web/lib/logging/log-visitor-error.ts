import "server-only";

import { logError } from "@/lib/logging";
import { getClientIp } from "@/lib/security/client-ip";
import { checkRateLimit } from "@/lib/security/rate-limit";

const VISITOR_LOG_LIMIT = { maxRequests: 20, windowSeconds: 60 };

export async function logVisitorError(
  requestHeaders: Headers | Promise<Headers>,
  source: string,
  message: string,
  context: Record<string, unknown>,
): Promise<void> {
  const address = getClientIp(await requestHeaders) ?? "unknown";
  if (!checkRateLimit(`visitor-error:${source}:${address}`, VISITOR_LOG_LIMIT).allowed) return;
  await logError(source, message, context);
}
