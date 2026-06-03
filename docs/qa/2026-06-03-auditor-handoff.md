---
TITLE: Auditor Handoff - Test Coverage Certification (Fase 3+4)
AI_CONTEXT: Read to understand the test net, how to run each tier, and known limitations.
DEPENDENCIES:
  - docs/architecture/technical-inventory/test-coverage-matrix.md
  - docs/qa/2026-06-02-audit-cert-findings.md
TECH:
  - nextjs
  - supabase
STATUS: active
---

# Auditor Handoff: Test Coverage Certification

Date: 2026-06-03. Scope: web + backend + shared packages (mobile deferred).

## Verdict

The actionable-bug backlog is **zero** (closed in Fase 2, merged `82e22cea`). Fase 3 closed the **13 test-coverage gaps** (missing tests, not bugs) that left the `pareto-testing` verdict at PARTIAL. The test net now covers every P0 flow with at least one real proof. Remaining gaps are documented below as known limitations with rationale, not defects.

## Coverage by domain

| Domain | Coverage | Where |
|---|---|---|
| Auth (proxy, guards, redirect, callback, confirm, logout) | unit + e2e | `tests/unit/auth/**`, `tests/e2e/auth/**`, `tests/e2e/redirects.spec.ts` |
| RLS (14 tables, INSERT/UPDATE parity, admin-positive + restrictive) | integration | `tests/integration/rls/multi-user-rls.integration.test.ts` |
| Edge functions (guard-order: method, auth, rate-limit, body cap, validation) | Deno unit | `supabase/functions/*/index.test.ts` |
| Notifications (optimistic mutations, realtime lifecycle) | unit | `packages/hooks/__tests__/use-mark-all-read.test.ts`, `use-realtime-notifications.test.ts` |
| Legal content XSS guard (DOMPurify) | unit | `apps/web/tests/unit/lib/sanitize-html.test.ts` |
| Error mapping (incl. 40001 optimistic concurrency) | unit | `apps/web/tests/unit/errors/supabase-errors.test.ts` |
| API routes (logout CSRF, ai-chat auth/degradation) | unit + e2e | `tests/unit/auth/logout-route.test.ts`, `tests/e2e/api-ai-chat.spec.ts` |

Full file-by-file matrix + per-flow status: `docs/architecture/technical-inventory/test-coverage-matrix.md`.

## How to run each tier

```bash
# Unit (web) — fast, no stack. Deploy/PR gate.
pnpm --filter @pareto/web test          # 674 pass

# Unit (shared packages: hooks, storage, validators, db, utils)
pnpm --filter './packages/*' test       # hooks 65 pass

# Integration (RLS, real local Supabase). Gated.
pnpm supabase:start
SUPABASE_INTEGRATION=1 pnpm --filter @pareto/web test -- tests/integration

# Edge functions (Deno). Runtime guard-order.
pnpm test:functions                     # 76 pass (see EF runner note below)

# E2E (agent-browser, real dev server + Supabase). Gated E2E=1.
pnpm dev                                # separate terminal
E2E=1 pnpm --filter @pareto/web test:e2e
```

E2E opt-in env flags:
- `E2E=1` — primary gate (all e2e specs).
- `E2E_CONFIRMATIONS=1` — the real-email signup-confirmation spec (needs `enable_confirmations=true` + Supabase restart).
- `AI_CHAT_LIVE=1` — the ai-chat streaming spec (makes a live OpenRouter call; flaky/costly, off by default).
- `SUPABASE_INTEGRATION=1` — RLS integration suite.

## Known limitations (documented, not defects)

1. **EF Deno runner** (`pnpm test:functions` uses `--node-modules-dir=auto --no-check`). pnpm's symlinked `node_modules` is not followed by Deno's `npm:` resolution (needs `auto`); `auto` then exposes pnpm's `@types/react`, which conflicts with `send-email-hook`'s React Email render type-check (needs `--no-check`). EF tests validate guard-order at RUNTIME; per-file type-check via `deno check <file>`. The send-email-hook react import is pinned exactly so the runner never clobbers the web app's React.
2. **email-link e2e flake in a fresh worktree** (DEBT-018): `password-recovery` + `email-change` specs flake on the auth-link round-trip in a manual worktree (env, not code). They pass in the main checkout / CI. otp-confirm avoids this by minting the token via `admin.generateLink` (no email delivery).
3. **e2e is non-blocking, no coverage-percent gate** (user decision: no new CI gates). The suite must be green locally; it is not a hard CI gate.
4. **`/error` multi-reason e2e** reduced to one representative reason: a multi-navigation agent-browser session flakes on snapshot reuse. The reason->message map is exhaustive in the source; one e2e proves the wiring.
5. **ai-chat live streaming** is opt-in (`AI_CHAT_LIVE=1`): a live provider call is flaky/costly. The default pass covers the 401 auth guard and 503 graceful degradation.
6. **Mobile deferred**: `apps/mobile/**` not covered in this pass (auditor scope is web+backend first).
7. **Deferred-by-design** (from Fase 1-2, unchanged): DEBT-016 (in-memory rate limiter), DEBT-017 (GDPR audit-email anonymization), ADR-0082 audit gap, T3-5 confirm_user_file target-entity ownership.

## What was NOT checked

- The ai-chat live streaming path against a real provider (gated, not run in the default pass).
- The two DEBT-018 email-link specs were not re-run to green in the worktree (known env flake; pass in main/CI).
- Mobile surfaces.
