# ADR-0097: Mobile OAuth — Explicit PKCE flowType in Native Supabase Client

**Status:** Superseded by 0137
**Date:** 2026-05-22
**Deciders:** juancva
**Tech:** supabase, expo, mobile, oauth

## Context

Slice 1 of the full-review-loop (auth + session + OAuth) found that `packages/db/src/client.native.ts` constructed a Supabase client via the vanilla `createClient()` factory (not `createBrowserClient` / `createServerClient`). The vanilla factory defaults to `flowType: "implicit"` when not explicitly set.

The mobile OAuth flow in `apps/mobile/src/lib/auth/oauth.ts` assumes PKCE: it relies on supabase-js to own the `code_verifier` state machine, and the callback handler parses the authorization `code` from the redirect URL. With `flowType: "implicit"` silently active, the OAuth provider would return access tokens directly in the URL fragment instead of a code-for-token exchange. The callback parser would not find the expected `code` parameter, and the sign-in would fail silently or fall through to an unexpected branch.

Web does not have this problem because `createBrowserClient` (from `@supabase/ssr`) defaults to PKCE automatically. The native client is the only surface where the default falls back to implicit.

Reviewers flagged this as S1-C01 with severity critical. The fix is a single line: `flowType: "pkce"` in the client config.

## Decision

**Native Supabase clients in this monorepo MUST explicitly set `flowType: "pkce"`** in the `createClient()` config when constructing for mobile.

```ts
// packages/db/src/client.native.ts
export function createClient() {
  return createSupabaseClient(env.SUPABASE_URL, env.SUPABASE_KEY, {
    auth: {
      storage: secureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: "pkce", // ADR-0097: explicit. Vanilla createClient defaults to "implicit".
    },
  });
}
```

This pattern is canonical for any platform-specific Supabase client construction that does NOT go through `@supabase/ssr` (which has its own PKCE default for browser).

## Alternatives considered

**Alternative 1: Leave `implicit` flow and parse fragment tokens manually.** Would require rewriting `oauth.ts` to parse `access_token` + `refresh_token` from the URL fragment instead of the `code` exchange path. Adds code, diverges from the web flow's PKCE pattern, and loses the security benefit of PKCE (proof-key-for-code-exchange is the OAuth 2.1 default for mobile/native clients per RFC 7636).

**Alternative 2: Wrap `createSupabaseClient` in a `createMobileClient` factory that hardcodes PKCE.** Would solve the same problem but adds an abstraction over a 1-line config. Not worth it for a setting that should be in the call site for grep-ability.

**Chosen: explicit `flowType: "pkce"` at the call site + ADR + cross-reference comment.** Surfaces the trap (vanilla default = implicit) for future devs reading the file. Cheapest fix.

## Consequences

- Mobile OAuth flow now matches web (PKCE on both surfaces).
- Any future change to `packages/db/src/client.native.ts` must preserve the `flowType: "pkce"` line; the inline comment + ADR reference prevent silent regression.
- Forks that customize the Supabase client config see the explicit setting and don't lose PKCE by accident.

## Verification

```bash
grep -n 'flowType' packages/db/src/client.native.ts
# Expected: flowType: "pkce" line present with ADR-0097 reference comment
```

## Related

- `agent-os/standards/frontend/mobile-auth-flow.md` (3-part pattern: getSession + onAuthStateChange + AppState)
- Slice 1 codification-queue.md entry S1-C01
- RFC 7636 — Proof Key for Code Exchange by OAuth Public Clients
