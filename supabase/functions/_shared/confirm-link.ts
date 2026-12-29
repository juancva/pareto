const CONFIRM_LINK_TYPES = ["recovery", "magiclink", "email_change", "invite"] as const;

export type ConfirmLinkType = (typeof CONFIRM_LINK_TYPES)[number];

export function isConfirmLinkType(type: string): type is ConfirmLinkType {
  return CONFIRM_LINK_TYPES.some((known) => known === type);
}

export function buildConfirmLink(
  type: ConfirmLinkType,
  tokenHash: string,
  siteUrl: string,
  redirectTo?: string | null,
): string {
  if (!tokenHash || tokenHash.trim() === "") {
    throw new Error(`buildConfirmLink: empty token_hash for type "${type}"`);
  }
  if (!siteUrl || siteUrl.trim() === "") {
    throw new Error(`buildConfirmLink: empty siteUrl for type "${type}"`);
  }

  const url = new URL("/confirm", siteUrl);
  url.searchParams.set("token_hash", tokenHash);
  url.searchParams.set("type", type);

  const next = type === "magiclink" ? pageAskedFor(redirectTo) : null;
  if (next !== null) url.searchParams.set("next", next);

  return url.toString();
}

function pageAskedFor(redirectTo: string | null | undefined): string | null {
  if (!redirectTo) return null;
  try {
    return new URL(redirectTo).searchParams.get("next");
  } catch {
    return null;
  }
}
