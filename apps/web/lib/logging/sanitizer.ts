import "server-only";

import { CARD_LIKE_RE } from "@/lib/sanitization/regex";
import { scrub, scrubText, scrubUrls, DB_POLICY, type ScrubPolicy } from "@/lib/sanitization/scrub";

export const REDACTED = DB_POLICY.redactionToken;

const STRICT_TRUE_VALUES = new Set(["true", "1", "yes"]);

const readStrictMode = (): boolean => {
  const raw = process.env.LOG_STRICT_PII?.toLowerCase() ?? "";
  return STRICT_TRUE_VALUES.has(raw);
};

function passesLuhn(run: string): boolean {
  const digits = run.replace(/\D/g, "").split("").map(Number).reverse();
  const doubled = digits.map((digit, index) => (index % 2 ? digit * 2 : digit));
  return doubled.reduce((sum, value) => sum + (value > 9 ? value - 9 : value), 0) % 10 === 0;
}

export function scrubMessage(text: string): string {
  return scrubText(scrubUrls(text, DB_POLICY), DB_POLICY).replace(CARD_LIKE_RE, (run) =>
    passesLuhn(run) ? REDACTED : run,
  );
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
