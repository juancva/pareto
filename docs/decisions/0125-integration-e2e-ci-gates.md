---
ID: ADR-0125
TITLE: Integration + E2E suites wired to CI (integration blocking, E2E non-blocking) with fail-loud env guard
AI_CONTEXT: Load when editing .github/workflows/web-ci.yml test jobs, the test:integration / test:e2e turbo tasks, the requireSuiteEnv guard, or when asked why integration tests block a PR but E2E does not, or how local Supabase keys reach CI.
DEPENDENCIES:
  - agent-os/standards/global/ci-test-gates.md
  - .github/workflows/web-ci.yml
  - apps/web/tests/utils/require-suite-env.ts
TECH: [supabase, nextjs]
---

# 0125. Integration + E2E suites wired to CI, with a fail-loud env guard

**Date:** 2026-06-01
**Status:** accepted

## Context and Problem Statement

The web app shipped real integration tests (`tests/integration/`, gated on `SUPABASE_INTEGRATION=1`)
and E2E tests (`tests/e2e/`, gated on `E2E=1`), but NO CI workflow ever ran them. `web-ci.yml` ran
only `vitest run tests/unit/`. Worse, each suite gates with `describe.skipIf(!RUN)`, so when the env
var is unset the suite SILENTLY PASSES (reports green having executed nothing). The result was an
illusory-green: the integration and E2E suites rotted undetected. Running them by hand surfaced two
real, pre-existing failures (a `legal_pages` RLS test that violated the 2-slug CHECK constraint, and an
email-change E2E that navigated to a wrong URL), neither of which any gate would have caught.

Two questions had to be locked: (1) which suites become CI gates and whether E2E blocks a PR, and
(2) how to stop the silent-skip from re-creating the illusory-green.

## Decision

1. **Integration tests are a BLOCKING CI gate.** A new `integration` job in `web-ci.yml` runs a real
   local Supabase on the ubuntu runner (`supabase start` + `supabase db reset`), then
   `pnpm turbo test:integration`. This matches `agent-os/standards/global/ci-test-gates.md`, which lists
   Integration under the Pre-merge gate (blocks merge to `dev`). ubuntu-latest has Docker, which
   `supabase start` needs (macOS runners do not, which is why `mobile-e2e.yml` is manual-only).

2. **E2E tests run in CI but are NON-BLOCKING** (`continue-on-error: true`). The same standard places
   E2E at the Staging gate (after merge to `dev`), not Pre-merge. agent-browser headless on ubuntu is a
   real flakiness risk; a blocking E2E job could trap `dev` on an infra failure rather than a code
   failure. The job reports and uploads artifacts on failure; it can be promoted to blocking (remove
   `continue-on-error`) once it proves stable across runs.

3. **Fail-loud env guard** (`apps/web/tests/utils/require-suite-env.ts`). Each suite now derives its
   `RUN` flag via `requireSuiteEnv("SUPABASE_INTEGRATION" | "E2E")`. Locally (no `CI`) a missing flag
   still skips (fast `pnpm test`, no Supabase prerequisite). In CI (`process.env.CI === "true"`, set by
   GitHub Actions) a missing flag THROWS, so a misconfigured job fails loudly instead of reporting a
   false green. The guard enforces only the primary flag; secondary opt-ins (e.g. `E2E_CONFIRMATIONS`)
   stay plain skips.

4. **Local Supabase keys are captured at runtime, not hardcoded.** Both jobs read
   `supabase status -o env` (fields `SERVICE_ROLE_KEY`, `PUBLISHABLE_KEY`, `API_URL`) into the job env.
   These are the well-known public demo keys (not secrets), same posture as `mobile-e2e.yml` hardcoding
   the anon key; capturing them survives any future local key-format change. No repo secret is required.

## Consequences

- Continuous safety net for the highest-value end-to-end paths (RLS isolation, admin RPC, welcome-email
  idempotency) on every PR that touches `apps/web/**`, `supabase/**`, or shared packages.
- The silent-skip illusory-green cannot recur in CI: a job that forgets to set its flag errors out.
- CI is slower on the integration job (`supabase start` + `db reset`, ~2-3 min) and on the E2E job
  (build + server + browser). The integration cost buys the blocking guarantee; the E2E cost is
  non-blocking.
- The E2E job's browser provisioning on ubuntu (agent-browser native binary + Chrome) is validated on
  the FIRST real Actions run. Because it is non-blocking, a first-run failure surfaces the gap without
  trapping `dev`.

## Alternatives considered

- **Manual gate only (run before releases).** Rejected: not a continuous safety net; the exact failure
  mode that let these suites rot.
- **E2E blocking from day one.** Rejected: contradicts `ci-test-gates` (E2E is a Staging gate) and risks
  trapping `dev` on agent-browser flakiness rather than real regressions. Staged promotion is safer.
- **Keep `describe.skipIf` without the guard.** Rejected: preserves the illusory-green that caused the
  debt.

## Verification

- Integration suite green locally via `pnpm turbo test:integration` with
  `CI=true SUPABASE_INTEGRATION=1` (13 passed, 3 skipped across 4 files). Note: the CI
  `integration` job exercises the 3 `SUPABASE_INTEGRATION`-gated files;
  `ssr-metadata.integration.test.ts` gates on `SSR_SMOKE` (needs a running server) and
  self-skips in this job by design.
- Guard proven on all three paths: flag set -> runs; no flag + no CI -> skips; `CI=true` + no flag ->
  throws `[test-health] ... expected in CI but is not set`.
- E2E suite (email-change + recovery + others) green locally headless via `pnpm turbo test:e2e`.
- First GitHub Actions run validates Supabase-on-runner and agent-browser provisioning (requires push).

## Follow-up (2026-06-02, PR #84)

The first real Actions run surfaced a gap this ADR did not anticipate: `signup-direct-entry.spec.ts`
failed only in CI (passed locally). Root cause was a server-side env gap, not a test or logic bug.

Key gotcha for any future E2E CI work: the `e2e` job starts the web server with `pnpm start`
(= `next start`), which runs in **`NODE_ENV=production`**. Server-side env vars are read at RUNTIME by
the running server process; they are NOT baked into the build like `NEXT_PUBLIC_*` vars. So they must be
set on the "Start web server" step's `env:`, not just on the build step or the test-runner step.

The signup E2E drives a real signup, which fires the server-side route `POST /api/auth/post-signup-email`.
Under production mode that route hit two missing-env throws before it could log the welcome email:

1. `createServiceClient()` (`lib/supabase/service.ts`) throws without `SUPABASE_SERVICE_ROLE_KEY`.
2. `sendEmail()` (`lib/email/index.ts`) throws `"RESEND_FROM_EMAIL is required in production"` when that
   var is unset AND `NODE_ENV=production`, before the no-API-key dev fallback runs.

Either 500 meant `log_email` never ran, so `has_welcome_email` stayed false and the spec's poll timed out.

Fix: add `SUPABASE_SERVICE_ROLE_KEY` (from the already-captured local `SERVICE_ROLE_KEY`) and a
placeholder `RESEND_FROM_EMAIL` to the "Start web server" step. `RESEND_API_KEY` is intentionally left
unset so the `lib/email` dev fallback (designed for E2E: it mirrors to `integration_logs` and returns
success) logs the welcome row without sending real email. The test assertion and poll were untouched.

Coupling watch-item: the placeholder `RESEND_FROM_EMAIL` is safe only while `RESEND_API_KEY` is unset.
If a future job sets a live `RESEND_API_KEY`, Resend will reject `noreply@localhost` as an unverified
sender; the from-address must change with it.
