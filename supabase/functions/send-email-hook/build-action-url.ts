export type EmailActionType =
  "signup" | "recovery" | "magiclink" | "email_change" | "reauthentication" | "invite";

const CONFIRM_TYPE_BY_ACTION: Record<EmailActionType, string> = {
  signup: "signup",
  recovery: "recovery",
  magiclink: "magiclink",
  email_change: "email_change",
  reauthentication: "magiclink",
  invite: "invite",
};

const FORWARDED_SIGNUP_PARAMS = ["next", "welcome", "consent"] as const;

const DEFAULT_SIGNUP_NEXT = "/portal/dashboard";

export function buildActionUrl(
  actionType: EmailActionType,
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

  const confirmType = CONFIRM_TYPE_BY_ACTION[actionType];
  if (!confirmType) {
    throw new Error(`buildActionUrl: unsupported action type "${actionType}"`);
  }

  const url = new URL("/confirm", siteUrl);
  url.searchParams.set("token_hash", tokenHash);
  url.searchParams.set("type", confirmType);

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
