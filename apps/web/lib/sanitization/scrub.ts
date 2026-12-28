import { SENSITIVE_KEYS, EMAIL_KEYS, keyMatches } from "./keys";
import {
  EMAIL_RE,
  INVITATION_CODE_RE,
  IPV4_RE,
  IPV6_RE,
  JWT_RE,
  LINK_TOKEN_RE,
  PUBLIC_ID_RE,
  REFUSED_BY_POSTGRES_RE,
  SUPABASE_SECRET_KEY_RE,
  URL_CREDENTIAL_RE,
  URL_QUERY_OR_FRAGMENT_RE,
  UUID_RE,
} from "./regex";

export type EmailKeyMode = "mask" | "redact" | "keep";

export interface ScrubPolicy {
  redactionToken: string;
  valuePatterns: readonly RegExp[];
  emailKeyMode: EmailKeyMode;
  redactedKeys: readonly string[];
}

const SECRETS_AND_PERSONAL_DATA = [
  JWT_RE,
  EMAIL_RE,
  SUPABASE_SECRET_KEY_RE,
  LINK_TOKEN_RE,
  INVITATION_CODE_RE,
];

export const DB_POLICY: ScrubPolicy = {
  redactionToken: "[REDACTED]",
  valuePatterns: [REFUSED_BY_POSTGRES_RE, ...SECRETS_AND_PERSONAL_DATA],
  emailKeyMode: "mask",
  redactedKeys: [],
};

export const POSTHOG_POLICY: ScrubPolicy = {
  redactionToken: "[redacted]",
  valuePatterns: [...SECRETS_AND_PERSONAL_DATA, UUID_RE, PUBLIC_ID_RE, IPV4_RE, IPV6_RE],
  emailKeyMode: "redact",
  redactedKeys: ["ip"],
};

const MAX_DEPTH = 16;

export function scrubText(text: string, policy: ScrubPolicy): string {
  return policy.valuePatterns.reduce(
    (acc, pattern) => acc.replace(pattern, policy.redactionToken),
    text,
  );
}

export function scrubUrls(text: string, policy: ScrubPolicy): string {
  return text
    .replace(URL_QUERY_OR_FRAGMENT_RE, policy.redactionToken)
    .replace(URL_CREDENTIAL_RE, policy.redactionToken);
}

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
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(value);
        return JSON.stringify(scrubValue(parsed, policy, depth + 1, ancestors));
      } catch {}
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
      Object.entries(value).map(([key, val]) => {
        if (keyMatches(key, EMAIL_KEYS)) {
          return [key, scrubEmailValue(val, policy)];
        }
        if (keyMatches(key, SENSITIVE_KEYS) || policy.redactedKeys.includes(key)) {
          return [key, policy.redactionToken];
        }
        return [key, scrubValue(val, policy, depth + 1, ancestors)];
      }),
    );
  } finally {
    ancestors.delete(value);
  }
};

export function scrub(value: string, policy: ScrubPolicy): string;
export function scrub(value: Record<string, unknown>, policy: ScrubPolicy): Record<string, unknown>;
export function scrub(value: unknown, policy: ScrubPolicy): unknown;
export function scrub(value: unknown, policy: ScrubPolicy): unknown {
  return scrubValue(value, policy, 0, new WeakSet());
}
