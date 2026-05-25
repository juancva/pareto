---
ID: ADR-0109
TITLE: Email-link E2E testing strategy (Mailpit real-email primary, Resend staging smoke)
AI_CONTEXT: Load when testing email-dependent auth flows (signup confirmation, password recovery, magic links, OTP) in E2E tests, or when a test is blocked because it cannot obtain an email link/token. Defines how the template tests the REAL email and the link inside it without forcing forkers into a paid dependency.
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
- **sign-up-success (TC007, failed):** in local Supabase, email confirmation is auto-confirmed, so signup logs straight into the dashboard. The "check your email" screen is bypassed.

Both reduce to: how does an automated test (local CI, or a cloud runner) get the email link without a human reading an inbox?

**Hard constraint (set by the user):** test the REAL email flow. NO simulation, NO local auto-confirm bypass, NO link-generation shortcut that skips actually sending the email. The email MUST actually be sent and the test MUST read the real sent email and extract the real link from it. The test must prove the email was sent with a correct, working link.

**Template constraint:** this is a forkable boilerplate. The chosen approach must NOT force forkers into a paid third-party dependency or extra signup just to run the test suite.

Two rounds of web research (2026 best practices, Supabase community + Makerkit + Playwright guides) were done. The second round, under the no-simulation constraint, superseded the first.

## Decision

**Primary (local + CI): Mailpit (the SMTP catcher bundled in `supabase start`).** When the app calls `signUp()` / `resetPasswordForEmail()`, Supabase Auth (GoTrue) actually sends the email via SMTP to the bundled Mailpit container (ports: 54324 HTTP/API, 54325 SMTP). The test reads the REAL email via Mailpit's HTTP API (`GET /api/v1/messages?query=to:<email>&limit=1` then `GET /api/v1/message/{id}` for the HTML body) and extracts the REAL link GoTrue generated, then navigates to it. This tests the real email, the real template, the real SMTP path, and the real link format. Zero cost. Zero forker dependency (already in the stack). This is what Makerkit (a leading commercial Next.js+Supabase template) uses.

**Resend (two complementary uses, NOT the default CI path):**
- **Manual visual QA:** the Resend dashboard shows every sent email with an HTML preview. This is the human "does the email look right?" check. No code needed.
- **Optional staging smoke test:** a forker who configured Resend SMTP on a staging Supabase project can run a separate test that sends a real signup email through Resend, then reads it via `GET https://api.resend.com/emails/:id` (the `html` field, available since Oct 2025) to extract the link. Proves the real production provider path (delivery, DNS, SPF/DKIM) that Mailpit cannot. NOT in the default CI suite because it requires the forker's `RESEND_API_KEY`, burns Resend quota, and sending to fake test addresses harms sender reputation.

Note: Resend CAN be used from local too (app emails via the SDK, or auth emails by pointing local Supabase SMTP at Resend via `config.toml`). Nothing technical blocks it. It is not the default test path for the cost/reputation/dependency reasons above, not because it is impossible.

**Demoted: `auth.admin.generateLink`.** It generates the link WITHOUT sending an email, so it tests nothing about the email template, SMTP config, or provider integration. Under the no-simulation constraint it is ruled out as a primary path. Legitimate residual use: unit tests of post-confirmation redirect behavior where you need a valid link but do not care how it was delivered. NOT a substitute for the real-email test.

**Rejected: disposable inbox services (Mailosaur, testmail.app, MailSlurp).** They test real delivery, but every one is paid and forces every forker to sign up + add an API key + manage billing just to run the template's tests. This violates the template constraint. Free tiers (~100/month) are too low for a CI loop.

**Rejected: other self-hosted catchers (MailHog, Inbucket, smtp4dev).** Mailpit already ships with the Supabase CLI; adding another SMTP catcher is complexity with no benefit. MailHog is abandoned (2022).

**Rejected: real webmail via agent-browser (Gmail).** Flaky (CAPTCHA, 2FA), real credentials in CI.

## Alternatives Considered

| Approach | Tests real email? | Forker cost | Forker dependency | CI reliability | Verdict |
|---|---|---|---|---|---|
| Mailpit (bundled) | YES | Zero | Zero | High | CHOSEN (local + CI) |
| Resend API (staging) | YES | Free tier 100/day | Resend account + key | Medium (latency) | Optional staging smoke |
| Disposable inbox | YES | Paid | Signup + key + billing | High | Rejected (forker burden) |
| MailHog/Inbucket/smtp4dev | YES | Zero | Manual Docker service | Medium | Rejected (Mailpit already there) |
| generateLink / admin bypass | NO | Zero | Zero | High | Demoted (unit tests only) |
| Local auto-confirm off | n/a | Zero | Zero | High | Rejected (no real test) |
| Real webmail (agent-browser) | YES | Zero | Real creds in CI | Low | Rejected (flaky, unsafe) |

## Scope and assumption (deferred decision)

This decision assumes the CURRENT default: local Supabase (`supabase start`) is the dev/CI target, so Mailpit is present at zero cost. A SEPARATE, deferred decision (future iteration) will evaluate whether the template should drop local Supabase + Docker in favor of online dev + prod projects only (easier onboarding for no-coder forkers, but 2-project free-tier limit + CI complications). If that decision lands as "online-only, no local", this ADR's primary path is revisited: with no local stack there is no Mailpit, so email tests would shift to the Resend API path (accepting its quota/reputation/dependency costs). Until then, Mailpit-primary stands.

## Consequences

**Positive:**

- Tests the real email end to end (send -> catch -> read -> extract link -> click) with zero cost and zero extra dependency for forkers. A fork clones and the email tests work out of the box on `supabase start`.
- Canonical 2026 pattern (Supabase community, Makerkit). Resolves TC004 and TC007 with the real flow, not a bypass.

**Negative / guards:**

- Mailpit had a reverse-DNS delay (~8s/email) on Docker Desktop macOS; fixed via `MP_SMTP_DISABLE_RDNS=true` (Supabase CLI issue #4451, fixed in recent CLI). Tests MUST poll for the message (with timeout), NOT use a fixed `sleep`.
- Parallel-test safety: use a unique email per test (`test+${uuid}@example.com`) and filter messages by a pre-signup timestamp. Do NOT global-`DELETE /messages` (race condition).
- CI: `supabase/setup-cli` + `supabase start` brings Mailpit along (adds ~4-5 min startup). No extra Docker service needed.
- The Resend staging path requires the forker's `RESEND_API_KEY` as a CI secret and a staging project with Resend SMTP configured; document it as an SOP, not a default gate.

**Implementation (follow-up, NOT yet done):**

- `packages/tests/helpers/mailpit.ts`: `waitForEmailTo(email, timeout)` (polls `http://localhost:54324/api/v1`), `extractLink(html)`. This is the PRIMARY helper.
- E2E tests (Playwright or agent-browser) for signup-confirmation and password-recovery that: trigger the flow, poll Mailpit for the real email, extract the real link, navigate to it, assert the result.
- Optional `packages/tests/helpers/resend.ts` for the staging smoke test (gated on `RESEND_API_KEY`).
- To exercise the confirmation screen locally, sign-up confirmation must be ENABLED in the test config (not auto-confirmed). Per the user constraint, the test suite tests the real confirmation flow, not the auto-confirm shortcut.
- After implementing, re-run TC004 + TC007 (or agent-browser equivalents) and update the coverage-matrix status from `partial` to `tested`.
- Full research (both rounds, code samples, sources): `docs/research/2026-05-25-email-link-e2e-testing.md`.
