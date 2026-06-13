---
TITLE: Password-Based Authentication
AI_CONTEXT: Load when modifying auth forms, adding auth methods, or debugging auth issues.
DEPENDENCIES:
  - ../../context/domain-rules/auth-flow.md
  - ../../architecture/technical-inventory/components.md
TECH: [supabase]
---

# Password-Based Authentication

Email/password authentication using `@supabase/ssr` with cookie-based sessions. Originally installed from the [Supabase UI auth block](https://supabase.com/ui/docs/nextjs/password-based-auth).

## Component to SDK Method Mapping

| Component          | SDK Method                                                                |
| ------------------ | ------------------------------------------------------------------------- |
| LoginForm          | `supabase.auth.signInWithPassword({ email, password })`                   |
| SignUpForm         | `supabase.auth.signUp({ email, password, options: { emailRedirectTo } })` |
| ForgotPasswordForm | `supabase.auth.resetPasswordForEmail(email, { redirectTo })`              |
| UpdatePasswordForm | `supabase.auth.updateUser({ password })` — with hash-adoption fallback (see below) |
| LogoutButton       | `supabase.auth.signOut()`                                                 |

## Hash-Adoption Fallback in UpdatePasswordForm

`@supabase/ssr` hardcodes `flowType: "pkce"` on every client it creates. PKCE recovery links carry a `?code=` query param and are handled by the `/callback` route. Admin-generated recovery links (via `generateRecoveryLinkAction`) emit OTP tokens instead: the URL carries `#access_token`, `#refresh_token`, and `#type=recovery` in the hash fragment.

`UpdatePasswordForm` contains a `useEffect` that runs once on mount and handles this case manually:

1. Parses `window.location.hash` for `#access_token + #refresh_token + #type=recovery`.
2. Calls `supabase.auth.setSession({ access_token, refresh_token })` to establish the session.
3. Cleans the hash via `history.replaceState` (prevents token replay if the page reloads).

Without this fallback, admin-generated recovery links land on `/update-password` with no active session, and the form submits to Supabase with no auth context, returning `AuthApiError: Auth session missing`.

This does NOT apply to the self-service `/forgot-password` flow, which uses the user-facing browser client with PKCE and routes through `/callback?code=...`.

## Redirect Behavior

All redirect validation uses the SSoT function `validateRedirectUrl` from `lib/auth/redirect.ts`.

| Component          | Success Redirect                                | URL Params Read                                               |
| ------------------ | ----------------------------------------------- | ------------------------------------------------------------- |
| LoginForm          | `?return-url=` validated, fallback `/protected` | `?return-url=`, `?returnUrl=` (compat), `?email=`, `?reason=` |
| SignUpForm         | `?return-url=` validated, fallback `/account`   | `?return-url=`, `?returnUrl=` (compat), `?email=`             |
| UpdatePasswordForm | `/login` (after 3s delay)                       | none                                                          |
| LogoutButton       | `/login` (no return URL)                        | none                                                          |
| Confirm route      | `?next=` validated, fallback `/`                | `?token_hash=`, `?type=`, `?next=`                            |
| ForgotPasswordForm | Shows success message (check email)             | none                                                          |

## Common Pattern

All auth forms follow the same implementation pattern:

1. `"use client"` directive
2. Local state: `useState` for form fields, error message, and loading flag
3. `createClient()` from `lib/supabase/client.ts` (browser client)
4. `try/catch` around SDK call with `error instanceof Error ? error.message` handling
5. `router.push()` on success, `setError()` on failure
6. Loading state disables submit button and shows spinner text

## Not Implemented Yet

- OAuth / social auth (Google, GitHub, etc.)
- MFA / 2FA (TOTP, SMS)
- Magic link login (as primary method)
- Phone auth
- Email change flow
- Session management UI (active sessions, revoke)

## Known Improvements

- Auth forms show raw SDK error messages to users (violates error-sanitization standard)
- No form validation library (Zod + react-hook-form recommended)
- No rate limiting on auth attempts
- Password strength indicator missing

## Related Standards

- See `.claude/skills/project-standards/reference/frontend-ui.md`
- See `.claude/skills/project-standards/reference/frontend-ui.md`
- See `.claude/skills/project-standards/reference/observability-logging.md`
