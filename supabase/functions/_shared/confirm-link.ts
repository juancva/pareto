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

  const next = type === "magiclink" ? pageAskedFor(redirectTo) : null;
  return confirmPage(siteUrl, { token_hash: tokenHash, type, next });
}

export function confirmPage(
  siteUrl: string,
  params: { token_hash?: string; type?: ConfirmLinkType; next: string | null },
): string {
  const url = new URL("/confirm", siteUrl);
  for (const [name, value] of Object.entries(params)) {
    if (value) url.searchParams.set(name, value);
  }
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
