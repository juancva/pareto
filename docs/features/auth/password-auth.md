---
ID: FEAT-AUTH-001
TITLE: Password-Based Authentication
AI_CONTEXT: Load when modifying auth forms, adding auth methods, or debugging auth issues.
DEPENDENCIES:
  - ../../context/domain-rules/auth-flow.md
  - ../../architecture/technical-inventory/components.md
---

# Password-Based Authentication

Email/password authentication using `@supabase/ssr` with cookie-based sessions. Originally installed from the [Supabase UI auth block](https://supabase.com/ui/docs/nextjs/password-based-auth).

## Component to SDK Method Mapping

| Component | SDK Method | Success Redirect |
|-----------|-----------|-----------------|
| LoginForm | `supabase.auth.signInWithPassword({ email, password })` | `/protected` |
| SignUpForm | `supabase.auth.signUp({ email, password, options: { emailRedirectTo } })` | `/auth/sign-up-success` |
| ForgotPasswordForm | `supabase.auth.resetPasswordForEmail(email, { redirectTo })` | Shows success message (check email) |
| UpdatePasswordForm | `supabase.auth.updateUser({ password })` | `/protected` |
| LogoutButton | `supabase.auth.signOut()` | `/auth/login` |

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

- See `agent-os/standards/frontend/form-patterns.md`
- See `agent-os/standards/frontend/async-ui-states.md`
- See `agent-os/standards/global/error-sanitization.md`
