/**
 * Field-level PII/secret redaction for server logs.
 *
 * Wrap any payload passed to logError/logAudit/logIntegration/logAnalytics
 * before it reaches `system_logs`, `audit_logs`, `integration_logs`, or
 * `analytics_events`.
 *
 * Adapted from build-new's Rails `filter_parameter_logging.rb` pattern
 * (build-new reverse-engineering report 2026-05-23, hallazgos CP-03 / SE-02).
 * SSoT standard: .claude/skills/project-standards/reference/observability-logging.md.
 * ADR addendum: docs/decisions/0022-posthog-optional-db-logging-default.md.
 *
 * Sister scrubber: apps/web/lib/observability/scrub.ts (regex value-scrub for
 * PostHog). Shared key list: apps/web/lib/sanitization/keys.ts (non-server-only).
 */
import "server-only";

// Shared key list (non-server-only so scrub.ts can also import it).
import { SENSITIVE_KEYS, EMAIL_KEYS, keyMatches } from "@/lib/sanitization/keys";

// Shared regex patterns (SSoT: lib/sanitization/regex.ts).
// UUID_RE is intentionally NOT imported: in DB log contexts, UUIDs are legitimate
// audit correlation keys (user_id, entity_id, file_id). Redacting them would
// destroy incident investigation. See lib/sanitization/regex.ts policy comment.
import { EMAIL_RE, JWT_RE } from "@/lib/sanitization/regex";

export const REDACTED = "[REDACTED]";

const STRICT_TRUE_VALUES = new Set(["true", "1", "yes"]);

const readStrictMode = (): boolean => {
  const raw = process.env.LOG_STRICT_PII?.toLowerCase() ?? "";
  return STRICT_TRUE_VALUES.has(raw);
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
  exemptEmail: boolean,
): unknown => {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    // Best-effort: if the string looks like JSON, parse, recurse, re-stringify.
    // Otherwise apply regex scrub to catch emails/JWTs in freeform text.
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(value);
        const cleaned = sanitizeValue(parsed, depth + 1, ancestors, strict, exemptEmail);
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
      return value.map((item) => sanitizeValue(item, depth + 1, ancestors, strict, exemptEmail));
    }

    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, val]) => {
        // Email keys checked FIRST: "email_address" should partial-mask, not get caught by the
        // "address" pattern in SENSITIVE_KEYS.
        if (keyMatches(key, EMAIL_KEYS)) {
          if (exemptEmail) return [key, val]; // forensic path: full value preserved
          return [key, strict ? REDACTED : maskEmail(val)];
        }
        if (keyMatches(key, SENSITIVE_KEYS)) {
          return [key, REDACTED];
        }
        return [key, sanitizeValue(val, depth + 1, ancestors, strict, exemptEmail)];
      }),
    );
  } finally {
    // Allow sibling branches to reuse the same legitimate shared object reference.
    // Cycle protection is ancestor-based (path from root), not visit-based.
    ancestors.delete(value as object);
  }
};

/** Options for sanitize(). All fields default to off/env-derived. */
export interface SanitizeOpts {
  /**
   * When true, values under EMAIL_KEYS are NOT masked (full value preserved).
   * Use ONLY for admin-only + append-only forensic audit sinks (e.g., audit_logs
   * via changeUserEmailAction). Other secrets (tokens, passwords, etc.) are still
   * redacted. Greppable: audit every use of this flag for security review.
   */
  exemptEmail?: boolean;
  /**
   * Override LOG_STRICT_PII env var for this call.
   * When true, emails are fully redacted instead of partially masked.
   */
  strict?: boolean;
}

/**
 * Recursively redact sensitive fields in a logging payload (object, array, or freeform string).
 *
 * - Sensitive keys (substring, case-insensitive): full mask "[REDACTED]"
 * - Email keys: partial mask "jua***@example.com" by default; full mask when LOG_STRICT_PII in {"true","1","yes"}
 * - opts.exemptEmail: skip email masking (for forensic audit paths only; other secrets still masked)
 * - Strings: scrub emails and JWTs by regex (defense-in-depth for freeform messages and stringified JSON)
 * - Arrays and nested objects traversed
 * - Cycle-safe (path-based ancestor tracking); cycles return "[REDACTED]"
 * - Depth ceiling 16; past the bound returns "[REDACTED]"
 * - Shared (non-cyclic) sub-objects preserved across branches
 */
export function sanitize(input: unknown, opts?: SanitizeOpts): unknown {
  const strict = opts?.strict ?? readStrictMode();
  const exemptEmail = opts?.exemptEmail ?? false;
  return sanitizeValue(input, 0, new WeakSet(), strict, exemptEmail);
}
