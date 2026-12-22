import "server-only";

import { scrub, scrubText, scrubUrls, DB_POLICY, type ScrubPolicy } from "@/lib/sanitization/scrub";

export const REDACTED = DB_POLICY.redactionToken;

const STRICT_TRUE_VALUES = new Set(["true", "1", "yes"]);

const readStrictMode = (): boolean => {
  const raw = process.env.LOG_STRICT_PII?.toLowerCase() ?? "";
  return STRICT_TRUE_VALUES.has(raw);
};

export function scrubMessage(text: string): string {
  return scrubText(scrubUrls(text, DB_POLICY), DB_POLICY);
}

export interface SanitizeOpts {
  exemptEmail?: boolean;
  strict?: boolean;
}

const resolvePolicy = (opts?: SanitizeOpts): ScrubPolicy => {
  const strict = opts?.strict ?? readStrictMode();
  const emailKeyMode = opts?.exemptEmail ? "keep" : strict ? "redact" : "mask";
  return emailKeyMode === DB_POLICY.emailKeyMode ? DB_POLICY : { ...DB_POLICY, emailKeyMode };
};

export function sanitize(
  input: Record<string, unknown>,
  opts?: SanitizeOpts,
): Record<string, unknown>;
export function sanitize(input: unknown, opts?: SanitizeOpts): unknown;
export function sanitize(input: unknown, opts?: SanitizeOpts): unknown {
  return scrub(input, resolvePolicy(opts));
}
