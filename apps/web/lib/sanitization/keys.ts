/**
 * Shared sensitive-key list and matcher for server log sanitization and
 * observability scrubbing.
 *
 * Non-server-only intentionally: consumed by the unified scrub core
 * (lib/sanitization/scrub.ts), which serves both the server-only DB applier
 * (lib/logging/sanitizer.ts) and the isomorphic PostHog applier
 * (lib/observability/scrub.ts). Do NOT add `import "server-only"` here.
 *
 * SSoT standard: .claude/skills/project-standards/reference/observability-logging.md
 */

/**
 * Keys that must NOT be redacted despite substring-matching SENSITIVE_KEYS.
 * Exact-match, case-insensitive. These are correlation tokens used for audit
 * trails and distributed tracing — redacting them silently breaks observability.
 */
export const SAFE_KEYS = ["idempotency_key", "idempotency-key", "request_id", "trace_id"] as const;

/**
 * Keys whose values are email addresses.
 * Handled with partial masking by default ("jua***@example.com"); full redact
 * when LOG_STRICT_PII=true. Checked BEFORE SENSITIVE_KEYS so that a key like
 * "email_address" gets partial masking instead of being caught by "address".
 */
export const EMAIL_KEYS = ["email"] as const;

/**
 * Full-redact tier: any key whose name contains one of these substrings
 * (case-insensitive) has its value replaced with "[REDACTED]" / "[redacted]".
 *
 * KNOWN FALSE POSITIVES (accepted trade-off):
 * - `password_changed_at` (timestamp) redacts. Acceptable: PII leak is permanent,
 *   timestamp loss is debug friction only.
 * - Correlation tokens in SAFE_KEYS are explicitly allowlisted and never reach
 *   this check even if their name matches a pattern here (e.g. `_key` suffix).
 */
export const SENSITIVE_KEYS = [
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

const keyIsSafe = (lowerKey: string): boolean =>
  SAFE_KEYS.some((safe) => safe.toLowerCase() === lowerKey);

/**
 * Returns true if the key matches any pattern in the list (case-insensitive
 * substring). The SAFE_KEYS allowlist is applied first: allowlisted keys always
 * return false, regardless of which patterns are passed.
 */
export function keyMatches(key: string, patterns: readonly string[]): boolean {
  const lower = key.toLowerCase();
  if (keyIsSafe(lower)) return false;
  return patterns.some((p) => lower.includes(p));
}
