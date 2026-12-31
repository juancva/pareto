import "server-only";

import type { Json } from "@repo/types";
import { CARD_LIKE_RE } from "@/lib/sanitization/regex";
import { scrub, scrubText, scrubUrls, DB_POLICY } from "@/lib/sanitization/scrub";

export const REDACTED = DB_POLICY.redactionToken;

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
}

type JsonObject = { [key: string]: Json | undefined };

export function sanitize(input: Record<string, unknown>, opts?: SanitizeOpts): JsonObject;
export function sanitize(
  input: Record<string, unknown> | undefined,
  opts?: SanitizeOpts,
): JsonObject | undefined;
export function sanitize(input: unknown, opts?: SanitizeOpts): unknown;
export function sanitize(input: unknown, opts?: SanitizeOpts): unknown {
  return scrub(input, { ...DB_POLICY, keepsEmails: opts?.exemptEmail });
}
