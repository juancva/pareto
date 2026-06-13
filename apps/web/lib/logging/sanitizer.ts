/**
 * DB-sink policy applier over the unified scrub core (ADR-0135).
 *
 * Wrap any payload passed to logError/logAudit/logIntegration/logAnalytics
 * before it reaches `system_logs`, `audit_logs`, `integration_logs`, or
 * `analytics_events`.
 *
 * Traversal lives in lib/sanitization/scrub.ts (one core walker shared with
 * the PostHog applier lib/observability/scrub.ts); keys/patterns SSoT in
 * lib/sanitization/. This module only resolves the DB policy variant:
 * LOG_STRICT_PII env override and the exemptEmail forensic option (ADR-0123).
 *
 * UUIDs are PRESERVED here by policy (forensic audit correlation ids);
 * the PostHog sink redacts them. See DB_POLICY/POSTHOG_POLICY.
 */
import "server-only";

import { scrub, scrubText, DB_POLICY, type ScrubPolicy } from "@/lib/sanitization/scrub";

export const REDACTED = DB_POLICY.redactionToken;

const STRICT_TRUE_VALUES = new Set(["true", "1", "yes"]);

const readStrictMode = (): boolean => {
  const raw = process.env.LOG_STRICT_PII?.toLowerCase() ?? "";
  return STRICT_TRUE_VALUES.has(raw);
};

/**
 * Strip emails and JWTs from a freeform string (e.g., error messages, stringified payloads).
 * Use ONLY for string-typed log fields; for objects use sanitize() which walks keys.
 */
export function scrubMessage(text: string): string {
  return scrubText(text, DB_POLICY);
}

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

const resolvePolicy = (opts?: SanitizeOpts): ScrubPolicy => {
  const strict = opts?.strict ?? readStrictMode();
  const emailKeyMode = opts?.exemptEmail ? "keep" : strict ? "redact" : "mask";
  return emailKeyMode === DB_POLICY.emailKeyMode ? DB_POLICY : { ...DB_POLICY, emailKeyMode };
};

/**
 * Recursively redact sensitive fields in a logging payload under DB_POLICY.
 *
 * - Sensitive keys (substring, case-insensitive): full mask "[REDACTED]"
 * - Email keys: partial mask "jua***@example.com" by default; full mask when
 *   LOG_STRICT_PII in {"true","1","yes"}; preserved with opts.exemptEmail
 * - Strings: emails and JWTs scrubbed by regex; UUIDs preserved (audit ids)
 * - Traversal guarantees (cycles, depth, JSON-shaped strings): see scrub core
 */
export function sanitize(input: unknown, opts?: SanitizeOpts): unknown {
  return scrub(input, resolvePolicy(opts));
}
