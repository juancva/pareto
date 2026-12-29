import { validateRedirectUrl } from "@/lib/auth/redirect";
import {
  isConfirmLinkType,
  type ConfirmLinkType,
} from "../../../../supabase/functions/_shared/confirm-link.ts";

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
  const type = params.get("type");
  if (!canBeAuthCode(tokenHash) || !type || !isConfirmLinkType(type)) return null;

  return { tokenHash, type, next: validateRedirectUrl(params.get("next")) };
}
