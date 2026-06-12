/**
 * Unified PII/secret scrub core. ONE walker, sink policies as data (ADR-0135).
 *
 * Universal module (no server-only imports): consumed by the server-only DB
 * applier (lib/logging/sanitizer.ts) and the isomorphic PostHog applier
 * (lib/observability/scrub.ts). Do NOT add `import "server-only"` here.
 *
 * Key/pattern SSoT stays in lib/sanitization/keys.ts and regex.ts; this module
 * owns the traversal semantics: key-name redaction (SAFE_KEYS-aware), value
 * regex scrubbing, JSON-shaped-string recursion, cycle safety, depth ceiling.
 *
 * The deliberate divergence between sinks is DATA, not code:
 *   - DB_POLICY keeps UUIDs (forensic audit correlation ids, ADR-0123 context)
 *     and partial-masks emails by default.
 *   - POSTHOG_POLICY redacts UUIDs (anti resource-path reconstruction / entity
 *     enumeration) and fully redacts email-keyed values.
 * Acceptance: tests/unit/sanitization/scrub-parity.test.ts.
 */
import { SENSITIVE_KEYS, EMAIL_KEYS, keyMatches } from "./keys";
import { EMAIL_RE, JWT_RE, UUID_RE } from "./regex";

/** How values under EMAIL_KEYS are handled. */
export type EmailKeyMode =
  | "mask" // partial mask "jua***@example.com" (DB default)
  | "redact" // full redaction token
  | "keep"; // preserved verbatim (forensic audit paths only, exemptEmail)

export interface ScrubPolicy {
  /** Replacement token. Casing is a sink convention ("[REDACTED]" DB, "[redacted]" PostHog). */
  redactionToken: string;
  /** Value regexes applied to every string (defense-in-depth for freeform text). */
  valuePatterns: readonly RegExp[];
  emailKeyMode: EmailKeyMode;
}

/**
 * DB logging sink (system_logs, audit_logs, …). UUID_RE intentionally absent:
 * UUIDs in DB logs are legitimate audit identifiers (user_id, entity_id);
 * redacting them would destroy incident investigation.
 */
export const DB_POLICY: ScrubPolicy = {
  redactionToken: "[REDACTED]",
  valuePatterns: [JWT_RE, EMAIL_RE],
  emailKeyMode: "mask",
};

/**
 * PostHog observability sink. UUIDs ARE redacted: in analytics contexts they
 * reconstruct resource paths and enumerate entities across users.
 */
export const POSTHOG_POLICY: ScrubPolicy = {
  redactionToken: "[redacted]",
  valuePatterns: [JWT_RE, EMAIL_RE, UUID_RE],
  emailKeyMode: "redact",
};

const MAX_DEPTH = 16;

/** Apply the policy's value regexes to a freeform string. */
export function scrubText(text: string, policy: ScrubPolicy): string {
  return policy.valuePatterns.reduce(
    (acc, pattern) => acc.replace(pattern, policy.redactionToken),
    text,
  );
}

/**
 * Partial mask for emails: keep first 3 chars of local part, replace rest with ***, keep domain.
 *   "juancamilo@example.com" -> "jua***@example.com"
 *   "not-an-email"           -> policy redaction token
 */
const maskEmail = (value: unknown, policy: ScrubPolicy): string => {
  if (typeof value !== "string") return policy.redactionToken;
  const atIdx = value.indexOf("@");
  if (atIdx <= 0) return policy.redactionToken;
  const local = value.slice(0, atIdx);
  const domain = value.slice(atIdx + 1);
  return `${local.slice(0, 3)}***@${domain}`;
};

const scrubEmailValue = (value: unknown, policy: ScrubPolicy): unknown => {
  switch (policy.emailKeyMode) {
    case "keep":
      return value;
    case "mask":
      return maskEmail(value, policy);
    case "redact":
      return policy.redactionToken;
  }
};

const scrubValue = (
  value: unknown,
  policy: ScrubPolicy,
  depth: number,
  ancestors: WeakSet<object>,
): unknown => {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    // Best-effort: if the string looks like JSON, parse, recurse, re-stringify
    // (closes the stringified-payload bypass). Otherwise regex-scrub the text.
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(value);
        return JSON.stringify(scrubValue(parsed, policy, depth + 1, ancestors));
      } catch {
        // fall through to regex scrub
      }
    }
    return scrubText(value, policy);
  }
  if (typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return policy.redactionToken;
  if (ancestors.has(value)) return policy.redactionToken;

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => scrubValue(item, policy, depth + 1, ancestors));
    }

    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, val]) => {
        // Email keys checked FIRST: "email_address" should follow emailKeyMode,
        // not get caught by the "address" pattern in SENSITIVE_KEYS.
        if (keyMatches(key, EMAIL_KEYS)) {
          return [key, scrubEmailValue(val, policy)];
        }
        if (keyMatches(key, SENSITIVE_KEYS)) {
          return [key, policy.redactionToken];
        }
        return [key, scrubValue(val, policy, depth + 1, ancestors)];
      }),
    );
  } finally {
    // Allow sibling branches to reuse the same legitimate shared object reference.
    // Cycle protection is ancestor-based (path from root), not visit-based.
    ancestors.delete(value);
  }
};

/**
 * Recursively redact sensitive data in a payload (object, array, or freeform string)
 * under the given sink policy.
 *
 * - SENSITIVE_KEYS (substring, case-insensitive): replaced with the policy token
 * - EMAIL_KEYS: handled per policy.emailKeyMode (mask / redact / keep)
 * - SAFE_KEYS allowlist (request_id, idempotency_key, trace_id) always preserved
 * - Strings: policy.valuePatterns regex scrub; JSON-shaped strings parsed and recursed
 * - Cycle-safe (path-based ancestor tracking); cycles return the policy token
 * - Depth ceiling 16; past the bound returns the policy token
 */
export function scrub(value: unknown, policy: ScrubPolicy): unknown {
  return scrubValue(value, policy, 0, new WeakSet());
}
