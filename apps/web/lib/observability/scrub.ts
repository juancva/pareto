import { scrub, scrubUrls, POSTHOG_POLICY } from "@/lib/sanitization/scrub";

export function scrubPII<T>(value: T): T {
  return scrub(value, POSTHOG_POLICY) as T;
}

export function scrubContext(
  context: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!context) return context;
  return scrubPII(context);
}

function scrubErrorText(text: string): string {
  return scrubPII(scrubUrls(text, POSTHOG_POLICY));
}

const MAX_CAUSE_DEPTH = 5;

export function scrubError(error: unknown, depth = 0): unknown {
  if (!(error instanceof Error)) return scrubPII(error);
  if (depth >= MAX_CAUSE_DEPTH) return undefined;

  const safe = new Error(scrubErrorText(error.message));
  if (safe.name !== error.name) safe.name = error.name;
  safe.stack = error.stack && scrubErrorText(error.stack);
  if (error.cause !== undefined) safe.cause = scrubError(error.cause, depth + 1);
  return safe;
}
