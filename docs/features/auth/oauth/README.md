---
TITLE: OAuth & Social Login
AI_CONTEXT: Load when implementing or modifying OAuth provider authentication (Apple, GitHub, etc.).
DEPENDENCIES:
  - ../README.md
TECH: [supabase, nextjs]
STATUS: implemented
---

# OAuth & Social Login

OAuth login via PKCE flow using `supabase.auth.signInWithOAuth()`. Implemented in Phase 13 with Apple and GitHub providers.

## Key files

- `components/oauth-buttons.tsx` — shared button component for all OAuth providers
- `app/(auth)/callback/route.ts` — PKCE code exchange handler (NEW in Phase 13)
- `components/login-form.tsx` — renders `<OAuthButtons>` below submit button
- `components/sign-up-form.tsx` — same as login-form

## Providers

Configured via `NEXT_PUBLIC_AUTH_PROVIDERS` env var (comma-separated: `"apple,github"`). No env var = buttons hidden. This avoids server-only env var detection issues in client components.

### GitHub (testable locally)

1. Create OAuth App in GitHub Settings > Developer Settings
2. Add `SUPABASE_AUTH_GITHUB_CLIENT_ID` and `SUPABASE_AUTH_GITHUB_CLIENT_SECRET` to Supabase Dashboard
3. Set callback URL: `{SITE_URL}/callback`

### Apple (requires Apple Developer account)

1. Apple Developer account + App ID + Service ID + private key
2. Configure in Supabase Dashboard under Authentication > Providers > Apple
3. Set callback URL: `{SITE_URL}/callback`

## Flow

```
User clicks provider button
  -> signInWithOAuth({ provider, redirectTo: "${origin}/callback" })
  -> Provider redirects to /callback?code=...
  -> exchangeCodeForSession(code)
  -> redirect to validateRedirectUrl(next) or DEFAULT_AUTHENTICATED_ROUTE
```

## Callback route

`app/(auth)/callback/route.ts` — handles `?code=` param from OAuth PKCE flow. Distinct from `/confirm` (which handles OTP token_hash flow). Both are listed in `PUBLIC_ROUTES` in `proxy.ts`.

## Security

- `validateRedirectUrl()` applied to `returnUrl` before embedding in OAuth callback URL (defense-in-depth)
- `redirectTo` always points to the project's own `/callback` route
