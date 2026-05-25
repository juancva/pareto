/**
 * Field-level PII/secret redaction for server logs.
 *
 * Wrap any payload passed to logError/logAudit/logIntegration/logAnalytics
 * before it reaches `system_logs`, `audit_logs`, `integration_logs`, or
 * `analytics_events`.
 *
 * Adapted from build-new's Rails `filter_parameter_logging.rb` pattern
 * (build-new reverse-engineering report 2026-05-23, hallazgos CP-03 / SE-02).
 * SSoT standard: agent-os/standards/global/logging-parameter-sanitizer.md.
 * ADR addendum: docs/decisions/0022-posthog-optional-db-logging-default.md.
 *
 * Sister scrubber: apps/web/lib/observability/scrub.ts (regex value-scrub for
 * PostHog). The two systems should converge into a shared lib/sanitization/
 * module; deferred to a follow-up to keep this PR scoped to lib/logging/.
 */
import "server-only";

/**
 * Sensitive key patterns (case-insensitive substring match).
 * Match anywhere in the key name; `passw` matches `password`, `password_confirmation`, `passwd`.
 *
 * KNOWN FALSE POSITIVES (accepted trade-off):
 * - `password_changed_at` (timestamp) redacts. Acceptable: PII leak is permanent, timestamp loss is debug friction only.
 * - Legitimate non-secret correlation tokens (idempotency_key, request_id, trace_id) are explicitly
 *   allowlisted below to preserve audit-trail correlation.
 */
const SENSITIVE_KEYS = [
  // Auth / secrets
  "passw",
  "passcode",
  "pin_code",
  "mfa_code",
  "token",
  "secret",
  "_key",
  "crypt",
  "salt",
  "certificate",
  "otp",
  "authorization",
  "bearer",
  "cookie",
  "security_answer",
  // Identity / fintech PII
  "ssn",
  "national_id",
  "tax_id",
  "dob",
  "birthdate",
  "birth_date",
  "phone",
  "address",
  "street",
  "postal",
  "zipcode",
  "iban",
  "swift",
  "account_number",
  "routing",
  "cvv",
  "cvc",
  "credit_card",
  "card_number",
] as const;

/**
 * Keys that must NOT be redacted despite matching SENSITIVE_KEYS by substring.
 * Used for non-secret correlation tokens that are critical for audit trails (Stripe idempotency,
 * tracing). Exact-match only; case-insensitive.
 */
const SAFE_KEYS = ["idempotency_key", "idempotency-key", "request_id", "trace_id"] as const;

const EMAIL_KEYS = ["email"] as const;

export const REDACTED = "[REDACTED]";

const STRICT_TRUE_VALUES = new Set(["true", "1", "yes"]);

// Shared regex patterns (SSoT: lib/sanitization/regex.ts).
// UUID_RE is intentionally NOT imported: in DB log contexts, UUIDs are legitimate
// audit correlation keys (user_id, entity_id, file_id). Redacting them would
// destroy incident investigation. See lib/sanitization/regex.ts policy comment.
import { EMAIL_RE, JWT_RE } from "@/lib/sanitization/regex";

const readStrictMode = (): boolean => {
  const raw = process.env.LOG_STRICT_PII?.toLowerCase() ?? "";
  return STRICT_TRUE_VALUES.has(raw);
};

const keyIsSafe = (lowerKey: string): boolean =>
  SAFE_KEYS.some((safe) => safe.toLowerCase() === lowerKey);

const keyMatches = (key: string, patterns: readonly string[]): boolean => {
  const lower = key.toLowerCase();
  if (keyIsSafe(lower)) return false;
  return patterns.some((p) => lower.includes(p));
};

/**
 * Partial mask for emails: keep first 3 chars of local part, replace rest with ***, keep domain.
 *   "juancamilo@example.com" -> "jua***@example.com"
 *   "ab@example.com"         -> "ab***@example.com"
 *   "not-an-email"           -> "[REDACTED]"
 */
const maskEmail = (value: unknown): string => {
  if (typeof value !== "string") return REDACTED;
  const atIdx = value.indexOf("@");
  if (atIdx <= 0) return REDACTED;
  const local = value.slice(0, atIdx);
  const domain = value.slice(atIdx + 1);
  return `${local.slice(0, 3)}***@${domain}`;
};

/**
 * Strip emails and JWTs from a freeform string (e.g., error messages, stringified payloads).
 * Use ONLY for string-typed log fields; for objects use sanitize() which walks keys.
 */
export function scrubMessage(text: string): string {
  return text.replace(JWT_RE, REDACTED).replace(EMAIL_RE, REDACTED);
}

const MAX_DEPTH = 16;

const sanitizeValue = (
  value: unknown,
  depth: number,
  ancestors: WeakSet<object>,
  strict: boolean,
): unknown => {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    // Best-effort: if the string looks like JSON, parse, recurse, re-stringify.
    // Otherwise apply regex scrub to catch emails/JWTs in freeform text.
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(value);
        const cleaned = sanitizeValue(parsed, depth + 1, ancestors, strict);
        return JSON.stringify(cleaned);
      } catch {
        // fall through to regex scrub
      }
    }
    return scrubMessage(value);
  }
  if (typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return REDACTED;
  if (ancestors.has(value as object)) return REDACTED;

  ancestors.add(value as object);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeValue(item, depth + 1, ancestors, strict));
    }

    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, val]) => {
        // Email keys checked FIRST: "email_address" should partial-mask, not get caught by the
        // "address" pattern in SENSITIVE_KEYS.
        if (keyMatches(key, EMAIL_KEYS)) {
          return [key, strict ? REDACTED : maskEmail(val)];
        }
        if (keyMatches(key, SENSITIVE_KEYS)) {
          return [key, REDACTED];
        }
        return [key, sanitizeValue(val, depth + 1, ancestors, strict)];
      }),
    );
  } finally {
    // Allow sibling branches to reuse the same legitimate shared object reference.
    // Cycle protection is ancestor-based (path from root), not visit-based.
    ancestors.delete(value as object);
  }
};

/**
 * Recursively redact sensitive fields in a logging payload (object, array, or freeform string).
 *
 * - Sensitive keys (substring, case-insensitive): full mask "[REDACTED]"
 * - Email keys: partial mask "jua***@example.com" by default; full mask when LOG_STRICT_PII in {"true","1","yes"}
 * - Strings: scrub emails and JWTs by regex (defense-in-depth for freeform messages and stringified JSON)
 * - Arrays and nested objects traversed
 * - Cycle-safe (path-based ancestor tracking); cycles return "[REDACTED]"
 * - Depth ceiling 16; past the bound returns "[REDACTED]"
 * - Shared (non-cyclic) sub-objects preserved across branches
 */
export function sanitize(input: unknown): unknown {
  return sanitizeValue(input, 0, new WeakSet(), readStrictMode());
}
