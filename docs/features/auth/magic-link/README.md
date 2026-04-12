---
TITLE: Magic Link Auth
AI_CONTEXT: Load when implementing or modifying magic link (passwordless) authentication.
DEPENDENCIES:
  - ../README.md
TECH: [supabase, nextjs]
STATUS: implemented
---

# Magic Link Auth

Passwordless login via `supabase.auth.signInWithOtp({ email })`. Implemented in Phase 13.

## Key files

- `components/magic-link-form.tsx` — client component with 4 async states (idle, loading, success, error)
- `app/(auth)/confirm/route.ts` — existing OTP confirm handler (handles `magiclink` type)
- `app/(auth)/login/page.tsx` — toggle between password and magic link views via `LoginToggle`

## Behavior

- User enters email, clicks "Send link"
- Anti-enumeration: always shows "Check your inbox" regardless of whether the email is registered (only surfaces 429 rate limit errors to guide the user)
- 60-second resend cooldown with countdown timer
- `emailRedirectTo`: `${origin}/confirm` (existing OTP route handler)
- Requires "Magic Links" enabled in Supabase Dashboard under Authentication > Providers

## Validation

- Zod schema: `z.object({ email: z.string().email() })`
- `isAuthError()` from SDK for error classification

## Toggle integration

`LoginToggle` client component (in `app/(auth)/login/page.tsx`) manages `authMethod` state (`"password" | "magic-link"`) and renders the appropriate form. The page itself remains a Server Component (exports `metadata`).
