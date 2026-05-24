/**
 * Field-level PII/secret redaction for server logs.
 *
 * Wrap any `context` object passed to logError/logAudit/logIntegration/logAnalytics
 * before it reaches `system_logs`, `audit_logs`, `integration_logs`, or `analytics_events`.
 *
 * Adapted from build-new's Rails `filter_parameter_logging.rb` pattern (CP-03 / SE-02).
 * SSoT standard: agent-os/standards/global/logging-parameter-sanitizer.md.
 * ADR: docs/decisions/0022-server-logging-and-posthog-observability.md (Sanitization).
 */
import "server-only";

const SENSITIVE_KEYS = [
  "passw",
  "token",
  "secret",
  "_key",
  "crypt",
  "salt",
  "certificate",
  "otp",
  "ssn",
  "cvv",
  "cvc",
  "authorization",
  "bearer",
  "cookie",
  "credit_card",
  "card_number",
] as const;

const EMAIL_KEYS = ["email"] as const;

export const REDACTED = "[REDACTED]";

const isStrictMode = (): boolean => process.env.LOG_STRICT_PII === "true";

const keyMatches = (key: string, patterns: readonly string[]): boolean => {
  const lower = key.toLowerCase();
  return patterns.some((p) => lower.includes(p));
};

/**
 * Partial mask for emails: keep first 3 chars of local part, replace rest with ***, keep domain.
 * Examples:
 *   "juan@example.com"  -> "jua***@example.com"
 *   "ab@example.com"    -> "ab***@example.com" (local part shorter than prefix length)
 *   "not-an-email"      -> "[REDACTED]" (no @, treat as unknown PII)
 */
const maskEmail = (value: unknown): string => {
  if (typeof value !== "string") return REDACTED;
  const atIdx = value.indexOf("@");
  if (atIdx <= 0) return REDACTED;
  const local = value.slice(0, atIdx);
  const domain = value.slice(atIdx + 1);
  const prefix = local.slice(0, 3);
  return `${prefix}***@${domain}`;
};

const MAX_DEPTH = 16;

const sanitizeValue = (value: unknown, depth: number, seen: WeakSet<object>): unknown => {
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return REDACTED;
  if (seen.has(value as object)) return REDACTED;
  seen.add(value as object);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1, seen));
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, val]) => {
      if (keyMatches(key, SENSITIVE_KEYS)) {
        return [key, REDACTED];
      }
      if (keyMatches(key, EMAIL_KEYS)) {
        return [key, isStrictMode() ? REDACTED : maskEmail(val)];
      }
      return [key, sanitizeValue(val, depth + 1, seen)];
    }),
  );
};

/**
 * Recursively redact sensitive fields in a logging context object.
 *
 * - Sensitive keys (substring, case-insensitive): full mask -> "[REDACTED]"
 * - Email keys: partial mask "jua***@example.com" by default; full mask when LOG_STRICT_PII=true
 * - Arrays and nested objects are traversed
 * - Cycles return "[REDACTED]" to avoid stack overflow
 * - Depth > 16 returns "[REDACTED]" (defensive bound)
 */
export function sanitize(input: unknown): unknown {
  return sanitizeValue(input, 0, new WeakSet());
}
