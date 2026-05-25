---
ID: ADR-0109
TITLE: Email-link E2E testing strategy (generateLink primary, Mailpit secondary)
AI_CONTEXT: Load when testing email-dependent auth flows (signup confirmation, password recovery, magic links, OTP) in E2E tests, or when a test is blocked because it cannot obtain an email link/token. Defines how the template obtains email links in tests without a real inbox.
DEPENDENCIES:
  - docs/decisions/0108-testsprite-discovery-layer.md
  - docs/architecture/technical-inventory/test-coverage-matrix.md
TECH: [supabase, nextjs, testsprite, playwright]
---

# 0109. Email-link E2E testing strategy

**Date:** 2026-05-25
**Status:** accepted

## Context and Problem Statement

The first TestSprite run (ADR-0108) blocked or failed on two flows for the same root reason: a test cannot complete an email-dependent flow without obtaining the link/token that normally arrives by email.

- **update-password (TC004, blocked):** navigating to `/update-password` without a valid recovery session correctly shows "Link expired". The happy path needs a real recovery link.
- **sign-up-success (TC007, failed):** in local Supabase, email confirmation is auto-confirmed, so signup logs straight into the dashboard and the "check your email" screen is bypassed. Testing the real confirmation screen needs confirmation enabled AND a way to obtain the confirmation link.

Both reduce to: how does an automated test (local CI, or a cloud runner like TestSprite that cannot reach `localhost`) get the email link without a human reading an inbox? Seven approaches were researched (web research, 2026 best practices, Supabase community + Makerkit + Clerk patterns).

## Decision

**Primary mechanism: `auth.admin.generateLink` (Supabase Admin API).** A server-side test helper calls `generateLink({ type, email, ... })` with the `service_role` key and reads `data.properties.action_link` (a full URL ready to navigate). This generates the confirmation/recovery link WITHOUT sending an email. It is deterministic, needs no polling, no inbox, works offline, and works identically local and against a staging project.

**Secondary mechanism: Mailpit HTTP API** (`http://127.0.0.1:54324/api/v1/...`, shipped by the Supabase CLI; the `[inbucket]` config key is legacy naming). Use it to validate the EMAIL ITSELF (subject, template rendering, link present in body), not to complete the auth flow.

**Cloud runner (TestSprite) path:** a guarded `POST /api/test/generate-link` Route Handler that returns only `{ action_link }`, gated behind `NODE_ENV !== 'production'` (404 in production builds). It uses the service_role key server-side so the cloud runner can obtain links without reaching `localhost:54324`.

**OTP/numeric-code flows:** a test-only DB trigger that pins a known code for `@test.*` emails (Clerk-style universal test code, Supabase equivalent). Gated to non-production migrations.

**Never:** drive a real webmail inbox (Gmail) with agent-browser. Fragile (CAPTCHA, 2FA, session expiry) and puts real credentials in CI. Explicitly rejected.

## Alternatives Considered

| # | Approach | Why not primary |
|---|---|---|
| 1 | Mailpit/Inbucket HTTP API | Great for email-content validation, but local-only and needs polling; secondary role. |
| 2 | Disposable inbox (Mailosaur, testmail.app) | External dependency + API key + cost; reserve for staging when the runner cannot reach localhost. |
| 3 | `auth.admin.generateLink` | CHOSEN primary: deterministic, no polling, local + staging. |
| 4 | DB token extraction | Fragile against Supabase internal schema; reserved for OTP flows only. |
| 5 | `enable_confirmations = false` | HIGH risk: hides real confirmation bugs. Local fast-iteration only, never the PR-gating suite. |
| 6 | Resend API (read sent email) | Couples test reliability to a paid provider + delivery timing; reserve for content QA on staging. |
| 7 | Real webmail via agent-browser | Rejected outright: flaky, real credentials in CI. |

## Consequences

**Positive:**

- Resolves TC004 and TC007 with one primary mechanism (`generateLink`).
- Canonical 2026 pattern (Supabase community repos, Makerkit, Clerk-equivalent for OTP).
- Fork-friendly: the helper is self-contained, needs only `SUPABASE_SERVICE_ROLE_KEY` (already printed by `supabase start`).

**Negative / guards:**

- `service_role` key MUST stay server-side. The `/api/test/generate-link` route MUST 404 in production. This is a security-critical guard: a leaked generate-link endpoint in prod is an account-takeover vector.
- The test-only OTP trigger MUST be excluded from production migrations.

**Implementation (follow-up, NOT yet done):**

- `packages/tests/helpers/auth.ts` (`getPasswordResetLink`, `getSignupConfirmLink`, admin client).
- `packages/tests/helpers/mailpit.ts` (`waitForEmailTo`, `extractLink`) for email-content validation.
- `apps/web/app/api/test/generate-link/route.ts` (guarded, non-production only).
- Re-run TestSprite TC004 + TC007 (or agent-browser equivalents) once the helper exists, then update the coverage-matrix status from `partial` to `tested`.
- Full research report with code samples + sources: `docs/research/2026-05-25-email-link-e2e-testing.md`.
