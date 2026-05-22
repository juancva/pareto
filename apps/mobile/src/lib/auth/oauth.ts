/**
 * Native OAuth (PKCE) for Pareto mobile.
 *
 * supabase-js owns the PKCE verifier/challenge when the client is created with
 * `flowType: 'pkce'` (the default in `@pareto/db`'s native client). We must
 * NOT generate or pass code_challenge ourselves: doing so creates a verifier
 * the SDK never stored, and the final exchange will fail.
 *
 * Flow:
 *   1. supabase.auth.signInWithOAuth({ skipBrowserRedirect: true }) -> URL
 *   2. WebBrowser.openAuthSessionAsync(url, redirectTo)
 *   3. Parse `code` from the callback URL
 *   4. supabase.auth.exchangeCodeForSession(code) -- SDK matches its own verifier
 *
 * Deep link: pareto://auth/callback (app.json expo.scheme).
 *
 * Security: never log tokens, code, or callback URL.
 */
import { createClient } from "@pareto/db";
import { handleAuthError } from "@pareto/db/errors";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

import { reportError, trackEvent } from "@/lib/observability";

WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = "apple" | "github";

export type OAuthResult =
  | { ok: true }
  | { ok: false; error: string; cancelled?: boolean };

/**
 * Kick off an OAuth flow for the given provider.
 *
 * Returns an OAuthResult. Never throws. Never logs tokens.
 */
export async function signInWithOAuth(provider: OAuthProvider): Promise<OAuthResult> {
  try {
    // S1-S11: lazy construction; SecureStore adapter is ready when user invokes OAuth
    const supabase = createClient();
    const redirectTo = Linking.createURL("/auth/callback");

    // supabase-js generates and stores the PKCE verifier internally.
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });

    if (error || !data?.url) {
      reportError(error ?? new Error("No OAuth URL returned"), { scope: "oauth", provider });
      // Route the SDK error through handleAuthError so the user never sees a
      // raw message (provider config detail, redirect URL mismatch, captcha
      // payload). Falls back to a generic sanitized string when no error obj.
      return { ok: false, error: error ? handleAuthError(error) : "Could not start sign-in." };
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, {
      showInRecents: false,
    });

    if (result.type === "cancel" || result.type === "dismiss") {
      return { ok: false, error: "Sign-in cancelled.", cancelled: true };
    }
    if (result.type !== "success" || !result.url) {
      return { ok: false, error: "Sign-in failed." };
    }

    const parsed = Linking.parse(result.url);
    const params = (parsed.queryParams ?? {}) as Record<string, string | undefined>;
    // S3: some providers (GitHub) return the code in the URL fragment (#code=…)
    // rather than the query string. Extract from both locations.
    const fragmentParams = (() => {
      const hash = result.url.match(/#(.*)/)?.[1] ?? "";
      const out: Record<string, string> = {};
      for (const pair of hash.split("&")) {
        const [k, v] = pair.split("=");
        if (k && v !== undefined) out[decodeURIComponent(k)] = decodeURIComponent(v);
      }
      return out;
    })();
    const code = params.code ?? fragmentParams.code;

    if (!code) {
      return { ok: false, error: "Sign-in failed." };
    }

    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      reportError(exchangeError, { scope: "oauth", provider });
      return { ok: false, error: "Could not complete sign-in. Please try again." };
    }

    trackEvent("auth_oauth_success", { provider });
    return { ok: true };
  } catch (err) {
    reportError(err, { scope: "oauth", provider });
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
