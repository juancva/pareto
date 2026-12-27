const LINK_ACTIONS = ["recovery", "magiclink", "email_change", "invite"] as const;

export type LinkAction = (typeof LINK_ACTIONS)[number];

export function isLinkAction(action: string): action is LinkAction {
  return LINK_ACTIONS.some((known) => known === action);
}

export function buildActionUrl(
  actionType: LinkAction,
  tokenHash: string,
  siteUrl: string,
  redirectTo: string | null | undefined,
): string {
  if (!tokenHash || tokenHash.trim() === "") {
    throw new Error(`buildActionUrl: empty token_hash for action "${actionType}"`);
  }
  if (!siteUrl || siteUrl.trim() === "") {
    throw new Error(`buildActionUrl: empty siteUrl for action "${actionType}"`);
  }

  const url = new URL("/confirm", siteUrl);
  url.searchParams.set("token_hash", tokenHash);
  url.searchParams.set("type", actionType);

  const next = actionType === "magiclink" ? pageAskedFor(redirectTo) : null;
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
