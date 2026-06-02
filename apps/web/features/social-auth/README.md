# Social Authentication

Adds Google, GitHub, and other OAuth providers to Pareto.

> **Status:** Manual installation. Automated CLI planned (see ADR-0027).

## Quick install (Supabase UI block)

```bash
npx shadcn@latest add https://supabase.com/ui/r/social-auth.json
```

This installs the Supabase UI social-auth block which includes the OAuth button and callback handler.

## Manual install

### 1. Create the OAuth button component

Create `components/auth/oauth-button.tsx` with a button that calls `supabase.auth.signInWithOAuth()`.

### 2. Create the callback route

Create `app/(auth)/callback/route.ts` that exchanges the OAuth code for a session via `supabase.auth.exchangeCodeForSession(code)`.

### 3. Update auth forms

Add the OAuth button to `components/login-form.tsx` and `components/sign-up-form.tsx`.

### 4. Verify public route (already done in base template)

`/callback` is already included in `PUBLIC_AUTH_ROUTES` in `lib/auth/routes.ts`, which
`isPublicRoute()` in `proxy.ts` checks. No manual update needed.

### 5. Configure Supabase

1. Go to Supabase Dashboard > Auth > Providers
2. Enable Google (or other provider)
3. Add your OAuth client ID and secret
4. Set the redirect URL to `https://<project>.supabase.co/auth/v1/callback`

### 6. Set environment variables

```env
SUPABASE_AUTH_GOOGLE_CLIENT_ID=your-client-id
SUPABASE_AUTH_GOOGLE_SECRET=your-client-secret
```

## What was removed from base template

Google OAuth was originally in the base template (Phase 1C) and removed in ADR-0027 to keep the base minimal. The implementation was well-tested and production-ready; it was removed for architectural reasons (not every fork needs social login), not quality reasons.
