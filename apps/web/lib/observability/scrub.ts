/**
 * PII scrubber for observability contexts.
 *
 * Forwarded context objects often originate from `withAction` or hand-written
 * call sites. Forks add custom callers and can leak emails / JWTs / UUIDs in
 * URL paths to PostHog without realizing it. The scrubber runs on every
 * context before it crosses the SDK boundary.
 *
 * Replacement strategy: redact in place rather than drop. PostHog filters work
 * better when the property exists with a placeholder string than when it goes
 * missing (alerts on missing keys are harder to author).
 */

// Shared regex patterns (SSoT: lib/sanitization/regex.ts).
// UUID_RE is imported here because observability contexts (PostHog) redact UUIDs
// to prevent resource-path reconstruction and entity enumeration across users.
// DB logging (sanitizer.ts) intentionally omits UUID_RE — see regex.ts policy comment.
import { EMAIL_RE, JWT_RE, UUID_RE } from "@/lib/sanitization/regex";

const REDACTED = "[redacted]";
const MAX_DEPTH = 4;

function scrubString(value: string): string {
  return value.replace(JWT_RE, REDACTED).replace(EMAIL_RE, REDACTED).replace(UUID_RE, REDACTED);
}

/**
 * Recursively scrub a value of common PII shapes. Cycles are not supported
 * (PostHog rejects cyclic objects anyway); depth caps at MAX_DEPTH.
 */
export function scrubPII<T>(value: T, depth = 0): T {
  if (depth >= MAX_DEPTH) return value;
  if (typeof value === "string") return scrubString(value) as unknown as T;
  if (Array.isArray(value)) {
    return value.map((v) => scrubPII(v, depth + 1)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = scrubPII(v, depth + 1);
    }
    return out as unknown as T;
  }
  return value;
}

/** Scrub a top-level context dictionary (no-op if undefined). */
export function scrubContext(
  context: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!context) return context;
  return scrubPII(context);
}
