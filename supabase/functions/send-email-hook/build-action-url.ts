const LINK_ACTIONS = ["signup", "recovery", "magiclink", "email_change", "invite"] as const;

export type LinkAction = (typeof LINK_ACTIONS)[number];

export function isLinkAction(action: string): action is LinkAction {
  return (LINK_ACTIONS as readonly string[]).includes(action);
}

const FORWARDED_SIGNUP_PARAMS = ["next", "welcome", "consent"] as const;

const DEFAULT_SIGNUP_NEXT = "/portal/dashboard";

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

  if (actionType === "signup") {
    const forwarded = extractForwardedParams(redirectTo);
    url.searchParams.set("next", forwarded.next ?? DEFAULT_SIGNUP_NEXT);
    if (forwarded.welcome !== undefined) {
      url.searchParams.set("welcome", forwarded.welcome);
    }
    if (forwarded.consent !== undefined) {
      url.searchParams.set("consent", forwarded.consent);
    }
  }

  return url.toString();
}

function extractForwardedParams(redirectTo: string | null | undefined): {
  next?: string;
  welcome?: string;
  consent?: string;
} {
  if (!redirectTo) return {};
  let params: URLSearchParams;
  try {
    params = new URL(redirectTo).searchParams;
  } catch {
    return {};
  }
  const result: { next?: string; welcome?: string; consent?: string } = {};
  for (const name of FORWARDED_SIGNUP_PARAMS) {
    const value = params.get(name);
    if (value !== null) result[name] = value;
  }
  return result;
}
