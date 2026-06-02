---
ID: ADR-0110
TITLE: Email-link auth flow (route through /callback, gate recovery form, record consent post-confirmation)
AI_CONTEXT: Load when working on signup confirmation, password recovery, or consent recording for email-confirmed users. Covers three bugs surfaced by ADR-0109 E2E implementation that affected every fork shipping with enable_confirmations=true.
DEPENDENCIES:
  - docs/decisions/0109-email-link-e2e-testing-strategy.md
  - apps/web/components/auth/sign-up-form.tsx
  - apps/web/app/(auth)/update-password/page.tsx
  - apps/web/components/auth/update-password-form.tsx
  - apps/web/app/(auth)/callback/route.ts
TECH: [supabase, nextjs]
---

# 0110. Email-link auth flow (route through /callback, gate recovery form, record consent post-confirmation)

**Date:** 2026-05-25
**Status:** accepted

## Context and Problem Statement

Implementing the ADR-0109 Mailpit E2E tests (signup confirmation + password recovery) exposed three real auth-flow bugs present in the template whenever `enable_confirmations = true`. Every fork shipping with email confirmation ON had all three:

1. **Signup confirmation link did not log the user in.** `emailRedirectTo` in the sign-up form pointed directly at the dashboard (`/portal/dashboard`). The PKCE `?code=` parameter landed on a page that never called `exchangeCodeForSession`, so the proxy bounced the unauthenticated request back to `/login`. Users confirmed their email and then saw the login page again instead of being logged in.

2. **Password recovery showed "Link expired".** The recovery `?code=` is a PKCE token: Supabase exchanges it client-side, strips it from the URL, and emits `INITIAL_SESSION` (with a session) rather than `PASSWORD_RECOVERY`. The update-password form only recognized `PASSWORD_RECOVERY` events and hash-based `#access_token` links (the older non-PKCE flow). Because `@supabase/ssr` strips the `?code=` before client-side render, there was no way for the form to distinguish a recovery arrival from any other logged-in session. The form was permanently locked for PKCE recovery links, showing "Link expired". As a secondary consequence, any already-logged-in user could navigate directly to `/update-password` and the client-side check could not detect them, leaving the password-change form open to them.

3. **Consent not recorded for confirmed-email signups.** With confirmation ON, the sign-up form has no session at submit time (the user has not yet clicked the link), so it cannot call `record_consent` via RPC. The form unmounts before the user ever confirms. Terms and privacy consent rows were silently missing in the database for all confirmed-email registrations.

These bugs were invisible in local development without `enable_confirmations = true` and without E2E tests driving the actual confirmation link.

## Decision

### Decision 1: Route `emailRedirectTo` through `/callback?next=`

`apps/web/components/auth/sign-up-form.tsx`: set `emailRedirectTo` to `/callback?next=/portal/dashboard` (or the appropriate destination). The `/callback` route handler runs `exchangeCodeForSession`, establishing a valid session before redirecting to the `next` destination. The form also routes post-submit to `/sign-up-success` when there is no active session (confirmation pending), instead of attempting an immediate dashboard redirect.

Why: `/callback` is the only server-side route that exchanges the PKCE code. Pointing `emailRedirectTo` at any other route bypasses the exchange and leaves the user unauthenticated.

### Decision 2: Capture the recovery signal server-side; gate the form on that signal

`apps/web/app/(auth)/update-password/page.tsx`: read `searchParams.code` (the URL is still intact on server render, before `@supabase/ssr` strips it) and pass a `cameViaRecovery` boolean prop to the form.

`apps/web/components/auth/update-password-form.tsx`: unlock the form on any of three conditions: (a) a `PASSWORD_RECOVERY` event, (b) `cameViaRecovery === true` (recovery link, PKCE path), or (c) a hash-based `#access_token` link (legacy non-PKCE path). Any other session (logged-in user navigating directly) stays locked and sees "Link expired".

Why: PKCE recovery emits `INITIAL_SESSION`, not `PASSWORD_RECOVERY`, and the code is stripped before client render. Server-side `searchParams.code` is the only reliable signal available before any JS runs. Gating on this prop also closes the hole where any logged-in session could reach the form.

### Decision 3: Tag the confirmation link with `consent=1`; record consent in `/callback`

`apps/web/components/auth/sign-up-form.tsx`: append `consent=1` to the `emailRedirectTo` URL when the user has accepted terms and privacy.

`apps/web/app/(auth)/callback/route.ts`: after `exchangeCodeForSession` succeeds, check `searchParams.consent`. If present, call `record_consent` RPC on the newly created session. The RPC records both terms and privacy consent with timestamp and metadata.

Why: with confirmation enabled, the sign-up form has no session to record consent. The `/callback` route is the first point where a session exists after confirmation. Tagging the link is the only way to carry the user's consent intent through the confirmation step.

## Consequences

**Positive:**

- Signup confirmation links now log the user in immediately after clicking (no second-login redirect).
- Password recovery works end-to-end via PKCE: the form unlocks on arrival and locks for non-recovery sessions.
- Consent is recorded for all confirmed-email signups; no silent data gap in the `consent_records` table.
- All three flows are covered by Mailpit E2E tests (see ADR-0109) that verify the real behavior.

**Negative / guards:**

- The `consent=1` query parameter approach relies on the confirmation link being used only once (Supabase invalidates PKCE codes on first use, so replay attacks cannot re-record consent). If a forker customizes the email template and strips query parameters, consent will silently not be recorded. The `/callback` handler should be monitored.
- `cameViaRecovery` is a prop, not auth state. It is accurate only for the initial page load (before any `onAuthStateChange`). If the page is navigated to without a fresh load, the prop is not re-evaluated. This is acceptable: recovery links always produce a fresh navigation.
- The server-side `searchParams.code` check means the recovery gate is a one-shot: once the code is exchanged and the URL is stripped, `cameViaRecovery` reverts to false on any subsequent render. The form remains usable because the `PASSWORD_RECOVERY` event (from `onAuthStateChange`) continues to gate it independently.

## Note on origin

These three issues were surfaced during the ADR-0109 E2E implementation session. The `/full-review-loop` run on the same session flagged the recovery form lock as a critical finding (1 critical resolved). Without real-email E2E tests, all three bugs would have remained invisible in normal development.
