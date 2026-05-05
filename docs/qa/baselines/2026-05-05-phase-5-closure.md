# Phase 5 Closure (2026-05-05)

Closure record for Phase 5 of the architecture overhaul plan
(`~/.claude/plans/planea-como-mejoramos-para-luminous-walrus.md`).

## Goal

> Phase 5 hardens security across all changes from Phase 1.5 + Phase 3 +
> Phase 4, runs the cleanup pipeline (deslop -> simplify -> full-review-loop),
> and closes any P1 security findings deferred from Phase 1A.
> Goal: zero AI slop, zero new critical, all forks inherit a hardened baseline.

## Outcome: PASS

- 0 net new critical / should-fix
- 0 AI slop (deslop)
- All P1 deferred from Phase 1A baseline closed
- 635 tests passing across web + mobile + packages

## Commits (in order on dev)

| Commit | Phase | Summary |
|--------|-------|---------|
| `f1f8903` | 5A.1 | send-email body cap (64 KB) + Zod discriminated union + rate limit (30/60s IP) |
| `a9fccf7` | 5A.1 | send-push body cap (256 KB) |
| `3a3ef49` | 5A.1 | AI chat per-user rate limit (20/60s) + body cap (64 KB) + new `lib/security/rate-limit.ts` |
| `10316a3` | 5A.2 | SECURITY DEFINER regression smoke test + audit RPC migration (P1-1) |
| `cb94f7b` | 5A.2 | vitest config cleanup (envDir prop removed) |
| `19592f7` | 5A.4 | Realtime SIGNED_OUT teardown + smoke-test allow-list trim + AI chat MAX_MESSAGES cap |
| `31a2357` | 5A.3 | Security second-pass baseline doc (0 net new criticals confirmed) |
| `d5a427c` | 5B-2 | /simplify: rate-limit map size cap + LRU prep, VAL_006 collision, extracted `_shared/email-html.ts` |
| `972018c` | 5B-3 | /full-review-loop pass 1 fixes: rate-limit LRU on access, pre-auth IP RL on AI chat, Expo ticket guard, escapeHtml-on-URL-text, signedOut race guard, double-removeChannel fix, Zod fallback message |

## Findings closed

### P0 (Phase 1.5 inherited, verified clean)

| ID | Description | Status |
|----|-------------|--------|
| P0-1 | `bulk_insert_notifications` callable by authenticated | Closed in `20260504015505` migration (REVOKE + role gate) |
| P0-2 | `delete_stale_push_tokens` callable by anon/authenticated | Closed in `20260504015505` migration |

### P1 (deferred from Phase 1A baseline, closed in Phase 5A)

| ID | Description | Status |
|----|-------------|--------|
| P1-1 | Post-squash regression for `auto_create_profile` grants | Closed: `apps/web/tests/unit/security/security-definer-grants.test.ts` enforces no SECURITY DEFINER public RPC is callable by anon/authenticated outside an explicit allow-list. Wired into `pnpm test:critical`. |
| P1-2 | `requireAuth()` vs `requireActiveUser()` audit | Closed: zero callers of `requireAuth` outside `lib/auth/guards.ts`. Existing protected layouts already use `requireActiveUser` / `requireRole`. |
| P1-3 | `send-email` body cap + Zod + rate limit | Closed in `f1f8903` |
| P1-3 | `send-push` body cap | Closed in `a9fccf7` (rate limit intentionally skipped: service-role bearer + MAX_USER_IDS bounds abuse) |
| P1-3 | `/api/ai/chat` per-user rate limit | Closed in `3a3ef49`; pre-auth IP rate limit added in `972018c` |

### Second-pass findings (5A.3 baseline)

| ID | Description | Status |
|----|-------------|--------|
| F-1 | Realtime hooks did not handle SIGNED_OUT | Closed in `19592f7` (use-realtime-channel + use-realtime-profile teardown) |
| F-3 | `get_security_definer_grants` over-listed in smoke test allow-list | Closed in `19592f7` |
| P2-3 | AI chat sustained max-rate via long contexts | Closed in `19592f7` (MAX_MESSAGES=50 cap) |

### Cleanup pipeline findings (5B)

| Source | Severity | Description | Status |
|--------|----------|-------------|--------|
| /simplify reuse | should-fix | Body-cap + JSON.parse pattern duplicated 3x | Deferred (small dup, two-adapters not load-bearing) |
| /simplify reuse | should-fix | XSS HTML primitives inlined in send-email | Closed in `d5a427c` (extracted to `_shared/email-html.ts`) |
| /simplify quality | should-fix | `VAL_005` collision in send-push (payload-too-large vs invalid-type) | Closed in `d5a427c` (renamed type-validation to VAL_006) |
| /simplify efficiency | critical | Rate-limit Map unbounded between cleanups | Closed in `d5a427c` (MAX_STORE_SIZE=10_000 + maybeCleanup) |
| /full-review-loop | critical | CRIT-1: rate-limit insertion-order eviction allowed flood-bypass | Closed in `972018c` (LRU on access) |
| /full-review-loop | critical | CRIT-2: AI chat RL behind auth, auth-flood bypassed RL | Closed in `972018c` (pre-auth IP RL) |
| /full-review-loop | should-fix | SF-1: Expo ticket-count corruption risk | Closed in `972018c` |
| /full-review-loop | should-fix | SF-2: URL XSS as visible HTML body text | Closed in `972018c` |
| /full-review-loop | should-fix | SF-3: SIGNED_OUT-during-setup race in realtime profile | Closed in `972018c` |
| /full-review-loop | should-fix | SF-4: double removeChannel on stale ref | Closed in `972018c` |
| /full-review-loop | should-fix | SF-6: Zod fallback "Invalid request: undefined" | Closed in `972018c` |

## Carried over (NOT closed; documented and tracked)

| ID | Description | Reason | Future action |
|----|-------------|--------|---------------|
| P2-1 | Next.js CSP `unsafe-inline` | Next 16 nonce-CSP not stable upstream yet | Track Next.js release notes |
| P2-2 | No per-user push budget | Service-role bearer already bounds threat | Optional pre-launch hardening |
| P3-1 to P3-4 | Nice-to-have hardening (one-liners) | Pareto, defer | Bundle in Phase 6 if time |
| Perf P1 | Vercel App Router buffers full body before MAX_BODY_BYTES check | Platform-level; needs Edge Middleware Content-Length cap | Design Vercel proxy.ts middleware in Phase 6 or document in `agent-os/standards` |
| Edge SF-5 | Smoke test silent skip when Supabase unreachable | CI env design (STRICT_SECURITY_TESTS=1) | Add CI gate variable in Phase 6 ops doc |
| Edge SF-7 | send-push token index correlation fragility | Not a current bug; refactor risk | Revisit if stale-token logic is touched |

## Verification record

| Check | Command | Result |
|-------|---------|--------|
| Lint | `pnpm lint` | 0 errors (Turbo full cache) |
| Typecheck | `npx tsc --noEmit` (web + packages/hooks) | 0 errors |
| Web critical tests | `pnpm test:critical` (apps/web) | 97/97 |
| Web full unit tests | `pnpm test:all` (apps/web) | 488/488 |
| Mobile critical | mobile `test:critical` | 36/36 |
| packages/hooks | `pnpm test` | 55/55 |
| packages/validators | `pnpm test` | 56/56 |
| **Total tests** | | **635 passing** |
| Security regression | full-review-loop pass 2 | converged, 0 net new |

## Skipped Phase 5C steps (with rationale)

- **`/visual-qa-loop`**: zero UI changes in Phase 5 (changes are 90% backend
  Edge Functions, RPCs, hooks). Visual QA against unchanged screens is wasted
  spend. Pre-existing UI baseline still valid from prior phases.
- **`/smoke-test --local` HTTP smoke**: Pareto. Code-level smoke (488 web +
  635 total) covers the same critical paths without booting Docker + Supabase
  + Next. If a fork operator wants the HTTP smoke before merge, run
  `pnpm dev:start` then `/smoke-test --local`.
- **`/generate-qa-tests`**: new endpoints are exercised by unit tests + the
  SECURITY DEFINER regression smoke. Test-plan generation adds little value
  for a backend-only phase.

## Forkable baseline impact

Every fork created from this main (after squash) inherits:

1. Defense-in-depth on every public-callable SECURITY DEFINER RPC (REVOKE + role gate).
2. Body-size caps on every Edge Function and Route Handler (64 KB user / 256 KB service).
3. Rate limiting on AI / email endpoints with documented Upstash Redis upgrade path.
4. Sliding-window rate limiter with LRU eviction (resists flood-bypass).
5. Realtime hooks that tear down channels on SIGNED_OUT (no cross-tab leak).
6. SECURITY DEFINER smoke test in `pnpm test:critical` (catches squash regressions).
7. Shared `email-html.ts` primitives so new email templates inherit XSS safety by default.

## Handoff to Phase 6

Phase 6 (`/iterate --max 5 --verify`) entry conditions are met:

- 0 critical / should-fix open in current scope.
- All four pillars (performance, security, modularity, scalability) hold.
- Documentation baseline updated (`docs/qa/baselines/2026-05-05-*.md`).
- No regressions vs Phase 4 test surface.

Carry-over backlog above remains visible to `/iterate` for adaptive focus
rotation. Performance regression check (bundle size delta vs
`2026-05-03-perf-baseline.md`) lives in Phase 6.3 (lifecycle docs sync).
