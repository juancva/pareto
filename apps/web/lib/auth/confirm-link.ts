import { validateRedirectUrl } from "@/lib/auth/redirect";

const CONFIRM_LINK_TYPES = ["recovery", "invite", "magiclink", "email_change"] as const;

export type ConfirmLinkType = (typeof CONFIRM_LINK_TYPES)[number];

const PRINTABLE = /^[\x21-\x7e]+$/;

export const canBeAuthCode = (value: string | null): value is string =>
  value !== null && PRINTABLE.test(value);

export interface ConfirmLink {
  tokenHash: string;
  type: ConfirmLinkType;
  next: string | null;
}

export function parseConfirmLink(params: URLSearchParams): ConfirmLink | null {
  const tokenHash = params.get("token_hash");
  const type = CONFIRM_LINK_TYPES.find((known) => known === params.get("type"));
  if (!canBeAuthCode(tokenHash) || !type) return null;

  return { tokenHash, type, next: validateRedirectUrl(params.get("next")) };
}
