import { scrub, scrubUrls, POSTHOG_POLICY } from "@/lib/sanitization/scrub";

function scrubErrorText(text: string): string {
  return scrub(scrubUrls(text, POSTHOG_POLICY), POSTHOG_POLICY);
}

const MAX_CAUSE_DEPTH = 5;

export function scrubError(error: unknown, depth = 0): unknown {
  if (!(error instanceof Error)) return scrub(error, POSTHOG_POLICY);
  if (depth >= MAX_CAUSE_DEPTH) return undefined;

  const safe = new Error(scrubErrorText(error.message));
  if (safe.name !== error.name) safe.name = error.name;
  safe.stack = error.stack && scrubErrorText(error.stack);
  if (error.cause !== undefined) safe.cause = scrubError(error.cause, depth + 1);
  return safe;
}
