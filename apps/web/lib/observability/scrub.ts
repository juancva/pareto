import { scrub, POSTHOG_POLICY } from "@/lib/sanitization/scrub";

export function scrubPII<T>(value: T): T {
  return scrub(value, POSTHOG_POLICY) as T;
}

export function scrubContext(
  context: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!context) return context;
  return scrubPII(context);
}

const MAX_CAUSE_DEPTH = 5;

// WHY: PostHog also sends `stack` and `cause`, which can echo user data.
export function scrubError(error: unknown, depth = 0): unknown {
  if (!(error instanceof Error)) return scrubPII(error);
  if (depth >= MAX_CAUSE_DEPTH) return undefined;

  const safe = new Error(scrubPII(error.message));
  if (safe.name !== error.name) safe.name = error.name;
  safe.stack = scrubPII(error.stack);
  if (error.cause !== undefined) safe.cause = scrubError(error.cause, depth + 1);
  return safe;
}
