/**
 * Action URL construction for the GoTrue Send Email Hook.
 *
 * This is the correctness surface of the hook: every auth email is only as good
 * as the link it carries. All links target the web app's `/confirm` route, which
 * calls `verifyOtp({ type, token_hash })` and then redirects.
 *
 * Contract with apps/web/app/(auth)/confirm/route.ts:
 *   - The route accepts `token_hash` + `type` query params.
 *   - Its VALID_OTP_TYPES are: signup, recovery, invite, magiclink, email_change, email.
 *     Note: `reauthentication` is NOT a valid confirm type. A reauthentication
 *     email is, in practice, a sign-in link, so we map it to `type=magiclink`
 *     (a working /confirm flow) rather than emit a link the route would reject.
 *   - For `recovery`, the route defaults `next` to /update-password.
 *   - For `signup`, we preserve `next`/`welcome`/`consent` from redirect_to so
 *     the post-confirmation destination and onboarding flags survive.
 *
 * Pure function: takes primitives, returns a string, throws on a missing
 * token_hash (a broken link must NEVER be sent silently). The orchestrator
 * catches the throw, logs it, and returns 5xx so GoTrue retries / the dev sees it.
 */

/** The GoTrue email action types we handle. */
export type EmailActionType =
  | "signup"
  | "recovery"
  | "magiclink"
  | "email_change"
  | "reauthentication"
  | "invite";

/**
 * The `type` query param value the /confirm route expects for each action.
 * `reauthentication` maps to `magiclink` (see file header); `invite` uses its
 * own confirm type.
 */
const CONFIRM_TYPE_BY_ACTION: Record<EmailActionType, string> = {
  signup: "signup",
  recovery: "recovery",
  magiclink: "magiclink",
  email_change: "email_change",
  reauthentication: "magiclink",
  invite: "invite",
};

/**
 * Params from a signup's `redirect_to` that we forward onto the /confirm URL.
 * `next` controls the post-confirmation destination; `welcome`/`consent` are
 * onboarding flags the web app reads after confirmation.
 */
const FORWARDED_SIGNUP_PARAMS = ["next", "welcome", "consent"] as const;

const DEFAULT_SIGNUP_NEXT = "/portal/dashboard";

/**
 * Build the `/confirm` action URL for an auth email.
 *
 * @param actionType  GoTrue `email_action_type`.
 * @param tokenHash   The OTP token hash. Throws if empty/missing.
 * @param siteUrl     Base URL. Caller prefers NEXT_PUBLIC_SITE_URL env var then
 *                    falls back to email_data.site_url (GoTrue's auth API origin,
 *                    which is wrong for app links — use env var whenever possible).
 * @param redirectTo  GoTrue `redirect_to` (used only for signup param forwarding).
 * @returns           Absolute `/confirm?...` URL.
 */
export function buildActionUrl(
  actionType: EmailActionType,
  tokenHash: string,
  siteUrl: string,
  redirectTo: string | null | undefined,
): string {
  if (!tokenHash || tokenHash.trim() === "") {
    // A link with no token is worthless and would land the user on /error.
    // Throw so the caller fails the request (5xx) instead of sending a dead link.
    throw new Error(`buildActionUrl: empty token_hash for action "${actionType}"`);
  }
  if (!siteUrl || siteUrl.trim() === "") {
    throw new Error(`buildActionUrl: empty siteUrl for action "${actionType}"`);
  }

  const confirmType = CONFIRM_TYPE_BY_ACTION[actionType];
  if (!confirmType) {
    throw new Error(`buildActionUrl: unsupported action type "${actionType}"`);
  }

  // URL handles all percent-encoding of query params for us.
  const url = new URL("/confirm", siteUrl);
  url.searchParams.set("token_hash", tokenHash);
  url.searchParams.set("type", confirmType);

  // Forward selected onboarding params from redirect_to for signup only.
  if (actionType === "signup") {
    const forwarded = extractForwardedParams(redirectTo);
    // Always set a `next` so the user lands somewhere sensible post-confirm.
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

/** Parse `next`/`welcome`/`consent` out of a redirect_to query string, if present. */
function extractForwardedParams(
  redirectTo: string | null | undefined,
): { next?: string; welcome?: string; consent?: string } {
  if (!redirectTo) return {};
  let params: URLSearchParams;
  try {
    params = new URL(redirectTo).searchParams;
  } catch {
    // redirect_to was not a parseable absolute URL; nothing to forward.
    return {};
  }
  const result: { next?: string; welcome?: string; consent?: string } = {};
  for (const name of FORWARDED_SIGNUP_PARAMS) {
    const value = params.get(name);
    if (value !== null) result[name] = value;
  }
  return result;
}
