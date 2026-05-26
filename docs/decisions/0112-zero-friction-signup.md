---
ID: ADR-0112
TITLE: Zero-friction signup (email confirmation disabled by default)
AI_CONTEXT: Load when working on signup, the sign-up form, email confirmation, /sign-up-success, GoTrue enable_confirmations, or the welcome email trigger point. Records why the template now ships with email confirmation OFF (signup grants an active session immediately) and what that means for the welcome email, the confirmation E2E, and forks that need verified email.
DEPENDENCIES:
  - docs/decisions/0109-email-link-e2e-testing-strategy.md
  - docs/decisions/0110-email-link-auth-flow.md
  - docs/decisions/0111-email-activation-and-dry-strategy.md
TECH: [supabase, nextjs, expo]
---

# 0112. Zero-friction signup (email confirmation disabled by default)

**Date:** 2026-05-26
**Status:** accepted

**Supersedes:** the prior prod-safe verified-signup default documented in the
`supabase/config.toml` `[auth.email]` comment and implied by ADR-0109/0110/0111
(which assumed `enable_confirmations = true`).

## Context

The template shipped with `enable_confirmations = true`: signup created an
UNCONFIRMED user, redirected to `/sign-up-success` ("Check your email"), and the
user could not sign in until they clicked the confirmation link. Locally the link
landed in Mailpit; in prod it required configured SMTP. The product owner decided
this friction is not the desired default for the template: a new user should be
able to use the app immediately after signing up.

Discovered/decided during the 2026-05-25/26 session. The sign-up form already
branched on `data.session` (it handled BOTH confirmation modes), so the change
was a single config flip with no app-code change required.

## Decisions

### 1. Ship `enable_confirmations = false`
`supabase/config.toml` `[auth.email].enable_confirmations = false`. `signUp`
returns an active session immediately; the user lands directly on
`/portal/dashboard`. No "Check your email" gate. Verified end-to-end via dogfood
(real browser) and curl (`GOTRUE_MAILER_AUTOCONFIRM=true`, signUp returns an
`access_token`).

### 2. The welcome email still fires (and is validatable)
With a session present, the sign-up form's `if (data.session)` branch calls
`triggerWelcomeEmail(session.access_token)` -> `POST /api/auth/post-signup-email`
(verified HTTP 200). This route already: authenticates via `getUser`, is
idempotent (`has_welcome_email` pre-check + unique index + `log_email` 23505
guard), rate-limits, and honors the admin toggle
`get_notification_flag('email_welcome_enabled')`. Delivery is real in prod via
Resend; locally `lib/email` uses its dev fallback (console log, no
`RESEND_API_KEY`). So confirmation-OFF does NOT remove the welcome email; it only
removes the blocking confirmation step. The `/callback` `welcome=1` path is now
reached only under confirmation-ON.

### 3. Consequences for the confirmation E2E and `/sign-up-success`
`apps/web/tests/e2e/auth/signup-confirmation.spec.ts` (P0, TC004) asserts the
confirmation-ON flow (real confirmation email + link click). It is now gated
behind `E2E_CONFIRMATIONS=1` so it does not become a landmine (a default `E2E=1`
run would hang on the Mailpit poll for an email that is never sent). A
direct-entry sibling spec (signup -> immediate session -> welcome in Mailpit) is
tracked as follow-up. The `/sign-up-success` route stays in the codebase; it is
reachable only when a fork flips confirmations back on.

### 4. Forks that REQUIRE verified email
Flip `enable_confirmations = true` in `supabase/config.toml`. Then
`/sign-up-success` and the signup-confirmation E2E become active again, and the
welcome email moves to the `/callback` `welcome=1` path post-confirmation. The
config comment documents this.

## Trade-offs

- **Weaker default for a fintech-targeted template.** Email ownership is no longer
  verified before first use. Accepted as a product decision; mitigated by the
  welcome email and the documented one-line flip for forks that need verification.
- **The TestSprite frontend plan** was updated (TC003 expects direct entry; TC007
  marked conditional) so a future re-run does not false-fail.

## TestSprite / coverage matrix

`docs/architecture/technical-inventory/test-coverage-matrix.md` already reflects
the new signup behavior. The TestSprite plan (`testsprite_tests/`) was updated in
the same session.
