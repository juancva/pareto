/**
 * PostHog-sink policy applier over the unified scrub core (ADR-0135).
 *
 * Forwarded context objects often originate from `withAction` or hand-written
 * call sites. Forks add custom callers and can leak emails / JWTs / UUIDs in
 * URL paths to PostHog without realizing it. The scrubber runs on every
 * context before it crosses the SDK boundary.
 *
 * Replacement strategy: redact in place rather than drop. PostHog filters work
 * better when the property exists with a placeholder string than when it goes
 * missing (alerts on missing keys are harder to author).
 *
 * Traversal lives in lib/sanitization/scrub.ts (one core walker shared with
 * the DB applier lib/logging/sanitizer.ts); keys/patterns SSoT in
 * lib/sanitization/. POSTHOG_POLICY redacts UUIDs (anti resource-path
 * reconstruction / entity enumeration) — the deliberate divergence from the
 * DB sink, which preserves them as audit ids.
 */
import { scrub, POSTHOG_POLICY } from "@/lib/sanitization/scrub";

/** Recursively scrub a value of common PII shapes under POSTHOG_POLICY. */
export function scrubPII<T>(value: T): T {
  return scrub(value, POSTHOG_POLICY) as T;
}

/** Scrub a top-level context dictionary (no-op if undefined). */
export function scrubContext(
  context: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!context) return context;
  return scrubPII(context);
}

const MAX_CAUSE_DEPTH = 5;

/**
 * Copy of an error that is safe to send: PostHog serializes `message`, `stack`
 * and the `cause` chain, and a cause is often a raw database error that echoes
 * user values. The original is never mutated.
 */
export function scrubError(error: unknown, depth = 0): unknown {
  if (!(error instanceof Error)) return scrubPII(error);
  if (depth >= MAX_CAUSE_DEPTH) return undefined;

  const safe = new Error(scrubPII(error.message));
  if (safe.name !== error.name) safe.name = error.name;
  safe.stack = scrubPII(error.stack);
  if (error.cause !== undefined) safe.cause = scrubError(error.cause, depth + 1);
  return safe;
}
