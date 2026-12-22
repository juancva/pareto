import type { EmailOtpType } from "@supabase/supabase-js";
import { DEFAULT_AUTHENTICATED_ROUTE, validateRedirectUrl } from "@/lib/auth/redirect";

const CONFIRM_LINK_TYPES: readonly EmailOtpType[] = [
  "signup",
  "recovery",
  "invite",
  "magiclink",
  "email_change",
  "email",
];

export const isSignupLink = (type: EmailOtpType): boolean => type === "signup" || type === "email";

export interface ConfirmLink {
  tokenHash: string;
  type: EmailOtpType;
  next: string;
}

export function parseConfirmLink(params: URLSearchParams): ConfirmLink | null {
  const tokenHash = params.get("token_hash");
  const type = CONFIRM_LINK_TYPES.find((known) => known === params.get("type"));
  if (!tokenHash || !type) return null;

  const fallback = type === "recovery" ? "/update-password" : DEFAULT_AUTHENTICATED_ROUTE;
  return { tokenHash, type, next: validateRedirectUrl(params.get("next"), fallback) };
}
