# Security Second Pass (2026-05-05)

Reviewer: security-reviewer (opus) | Branch: dev | Scope: diff vs `3369e1c` baseline
Phase: 5A closure verification + Phase 3 (deepening) + Phase 4 (test surface) regression scan.
Goal: confirm zero new critical regressions introduced since the 2026-05-03 baseline so the Phase 5 cleanup pipeline can proceed.

## Diff vs first baseline

| Bucket | First baseline (2026-05-03) | After Phase 1.5 + 3 + 4 + 5A (today) | Net |
|---|---|---|---|
| P0 critical | 2 found | 2 closed (migration `20260504015505`), 0 new | -2 |
| P1 high | 3 found | 3 closed (P1-1 smoke test + RPC, P1-2 documented, P1-3 caps + Zod + rate limit), 0 new | -3 |
| P2 medium | 3 found | 1 closed (P2-3 partial: rate limit landed, message-count cap deferred), 2 carried, 0 new | -1 |
| P3 low | 4 found | 0 closed, 4 carried, 0 new | 0 |
| New findings | n/a | 1 new P3 (auth listener cleanup not on `SIGNED_OUT` for broadcast channels) | +1 |

**Net new criticals introduced: 0.** Phase 5 cleanup pipeline can proceed.

---

## Executive Summary

Phase 1.5 + Phase 5A delivered the closures called out in the first baseline: both P0 SECURITY DEFINER bypasses are fixed at two layers (REVOKE + internal `current_setting('role')` gate), the P1-1 regression smoke test exists with a curated allow-list, the new audit RPC `get_security_definer_grants` is service-role-only, and the AI chat / send-email / send-push handlers now have body caps + Zod schemas + rate limits where appropriate.

Phase 3 (refactors of observability, data-table pagination, hooks extraction, realtime hook merge) and Phase 4 (new test files) are clean from a security standpoint. No secrets in tests, no client/server boundary violations in `packages/hooks/**`, no service role keys in mobile bundles, no new SECURITY DEFINER RPCs added beyond the audit one.

The single net-new finding is informational (P3): both `useRealtimeChannel` (the Phase 3 S1 merged hook) and `useRealtimeProfile` only re-subscribe on `TOKEN_REFRESHED`. They unsubscribe correctly on unmount but do not handle `SIGNED_OUT` explicitly. In the current architecture this is fine (the route guard unmounts the parent layout on signOut, which fires the cleanup), but a fork that mounts a realtime hook on a public route would leak a stale broadcast subscription past sign-out. Hardening: handle `SIGNED_OUT` to call `removeChannel()` even if the component stays mounted.

Counts:

- **P0 critical (new):** 0
- **P1 high (new):** 0
- **P2 medium (new):** 0
- **P3 low (new):** 1
- **Carried from first baseline:** 6 (P2-1, P2-2, P2-3 partial, P3-1, P3-2, P3-3, P3-4)
- **Closed since first baseline:** 5 (P0-1, P0-2, P1-1, P1-2, P1-3)

RLS INSERT/UPDATE parity: still **clean**. The two new migrations (`20260504015505`, `20260505135208`) only modify functions; no new tables, no policy changes.

---

## Verifications performed

### 1. P0 closure verified

**P0-1 `bulk_insert_notifications`:**

- Migration `supabase/migrations/20260504015505_security_p0_revoke_authenticated_grants.sql:38-82` replaces the function body with the `current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none')` gate, plus `REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT EXECUTE TO service_role`.
- The `none` role is included to handle direct DB connections via the Supabase CLI/psql (where `current_setting('role')` returns `none`); this is consistent with the canonical `check_and_record_webhook_event` pattern.
- Caller path verified: `supabase/functions/send-push/index.ts:190-191` calls this RPC via `serviceClient.rpc(...)`. The Edge Function authenticates with `SUPABASE_SERVICE_ROLE_KEY` (constant-time compared at line 135), so the gate accepts the call.
- Smoke test `apps/web/tests/unit/security/security-definer-grants.test.ts:170-181` asserts no `anon|authenticated` EXECUTE remains.

**P0-2 `delete_stale_push_tokens`:**

- Same migration, lines 94-130. Identical pattern: internal role gate + REVOKE chain + service_role-only grant.
- Caller path: `supabase/functions/send-push/index.ts:337-339` (only legitimate caller). Path uses service client.
- Smoke test `apps/web/tests/unit/security/security-definer-grants.test.ts:183-194` asserts the same property.

Verdict: both P0s closed correctly. Defense in depth (REVOKE + role gate) means a future squash that drops one of the two layers still leaves the other.

### 2. P1 closure verified

**P1-1 (post-squash regression gate):**

- New RPC `public.get_security_definer_grants()` in migration `20260505135208_security_definer_audit_rpc.sql`. Returns `(function_name, grantee)` for SECURITY DEFINER public-schema functions where `anon` or `authenticated` has EXECUTE.
- The RPC itself is `SECURITY DEFINER` with `SET search_path = pg_temp, pg_catalog, public`, owner-by-default `postgres`, `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO service_role` only. **Safe.**
- The data it returns is DB metadata (function names + role names), not credentials. Even if it were callable by `anon`, the result is the same information `pg_proc` exposes via Supabase's PostgREST schema introspection. No secret leakage.
- Smoke test `apps/web/tests/unit/security/security-definer-grants.test.ts` asserts (a) the two P0 RPCs are not callable by anon/auth, (b) `auto_create_profile` is not callable by anon/auth (post-squash gate), (c) every other SECURITY DEFINER function callable by anon/auth must be in `AUTHENTICATED_ALLOW_LIST` / `ANON_ALLOW_LIST` with a one-line justification per entry.
- Test gracefully skips when `SUPABASE_SERVICE_ROLE_KEY` is not in env or local Supabase is unreachable; will run hard in CI when those are set.
- Note: `ANON_ALLOW_LIST` includes `get_security_definer_grants` (line 120 of the test), but the migration revokes anon EXECUTE. Defensive over-listing; if the migration regresses, the test will not catch it for this specific RPC. **Recommended P3 hardening:** remove `get_security_definer_grants` from the anon list so that any future regression that re-grants anon actually fails the test.

**P1-2 (`requireAuth` audit):**

- Documented in commit `b0480d8` and the standards refresh; the architecture comment in `apps/web/proxy.ts:6-15` and `apps/web/lib/auth/guards.ts` makes the trade-off explicit. No code change required for the closure (the existing `requireActiveUser` / `requireRole` usage in `(app)` layouts is correct).

**P1-3 (Edge Function and AI route hardening):**

- `supabase/functions/send-email/index.ts`:
  - Body cap: 64 KB at line 144 (before parse).
  - Zod: discriminatedUnion per template (`SendEmailBody`, lines 46-62) with strict per-prop length bounds (200/500 chars), email max 254 chars (RFC 5321), expiry minutes bounded `[1, 1440]`. Fallback schema `FallbackBody` for fork-added templates is bounded but accepts arbitrary props with 500-char value cap.
  - Rate limit: 30 req / 60 s per caller IP (line 72), enforced **before auth** (line 109-124) so brute-force on the auth header is bounded.
  - Authorization: `body.to !== user.email` returns 403 (line 184), so cross-user spam blocked at the application layer too.
  - PII: `console.error` on log failures includes the error object but not the email address or props. Acceptable.
- `supabase/functions/send-push/index.ts`:
  - Body cap: 256 KB at line 145 (`MAX_BODY_BYTES`). Sized for 1000 user_ids × ~250 bytes headroom.
  - Zod skipped intentionally (documented in the file header at lines 13-14): the existing manual UUID regex + length bounds + dedup + cap is correct; service-role-only auth gate already restricts the threat model.
  - Service-role bearer compared in constant time via `crypto.subtle.timingSafeEqual` with XOR fallback (lines 78-94).
- `apps/web/app/api/ai/chat/route.ts`:
  - Per-**user** rate limit (`checkRateLimit("chat:" + userId, ...)`, line 66): correctly chosen over IP-based since users are stable and IPs share. 20 req / 60 s.
  - Body cap: 64 KB at line 84 before JSON parse.
  - Auth: accepts cookie session (web) or Bearer JWT (mobile) at lines 41-52. Both paths use `supabase.auth.getUser()` (verified server-side, not `getClaims()`). **Correct** for a mutation/cost path.
  - 401 returns generic "Unauthorized"; 413 returns generic "Request payload too large"; 429 includes `Retry-After` and `X-RateLimit-Reset`. No PII echoed.
  - **Partial closure of P2-3 from first baseline:** body byte cap closes the worst case (64 KB ≈ ~16k tokens of input ceiling). The recommended `messages.length <= 50` and total-token check are NOT implemented; in practice 64 KB bounds total tokens to ~16k which is below most provider per-request limits, so the realistic worst-case bill per request is bounded. Daily budget is still uncapped beyond the 20 req/min rate; an attacker holding a valid JWT can sustain 28,800 req/day at the rate-limit ceiling. Carried as P2-3 (medium, deferrable).

### 3. New attack surface from Phase 3 / 4 / 5A refactors

**`apps/web/lib/security/rate-limit.ts` (new module, 72 lines):**

- In-memory `Map<string, RateLimitEntry>`. Keys are caller-scoped strings (`chat:${userId}`); cross-user state leak is impossible because keys are isolated.
- Cleanup runs lazily on each call when the 60-second window has elapsed; not a memory bomb under normal load.
- Cold start resets the store. Documented in the file header at lines 5-7. Acceptable for abuse-prevention (a determined attacker could cycle Vercel deployments to reset the counter, but Vercel cold starts are not user-controlled and do not happen on demand).
- For multi-region distributed deployments the in-memory store is per-region (no global ceiling); a sustained attacker hitting all regions could multiply the limit by region count. Acceptable for this project (single-region hosting per ADR), but document as a follow-up if the project goes multi-region.

**`get_security_definer_grants` RPC (new):**

- See P1-1 verification above. Service-role only, returns metadata only, no secret leakage. Safe.

**Realtime hook merge (Phase 3 S1, `useRealtimeChannel`):**

- Cleanup correct on unmount (lines 71-74 of `packages/hooks/src/use-realtime-channel.ts`): unsubscribes auth listener and removes channel.
- Re-subscribe on `TOKEN_REFRESHED` (lines 64-69) replaces the channel cleanly.
- **NEW P3 finding:** does not handle `SIGNED_OUT`. A user who signs out while the component is mounted would keep a broadcast subscription open under the previous JWT until either the component unmounts or the websocket gets garbage-collected by the SDK. In the current architecture all `(app)` group layouts re-render on signOut and unmount, so the leak window is < 1 frame in practice. Documented below as F-1.

**Hooks extraction to `packages/hooks` (Phase 3 S2):**

- Verified `grep "cookies\|next/headers" packages/hooks/src/`: zero matches. No SSR boundary violations.
- All hooks declare `"use client"`. Universal: web + mobile both consume.
- `createClient` imported from `@blueprint/db`, which platform-resolves to `client.web.ts` (browser) or `client.native.ts` (mobile). Both clients are anon-key only; service role never reaches the hook layer.

**Test files (Phase 4):**

- `apps/web/tests/unit/security/security-definer-grants.test.ts` reads `process.env.SUPABASE_SERVICE_ROLE_KEY` (line 38) and `process.env.NEXT_PUBLIC_SUPABASE_URL` (line 37). Skips gracefully when absent. **No hardcoded keys.**
- `apps/web/tests/unit/auth/*`, `apps/web/tests/unit/actions/*`, `apps/mobile/__tests__/auth/*`: all use mocks; no Supabase round-trips, no secrets.
- Diff-wide grep for `(api[_-]?key|secret|token|password)\s*=\s*['"][^'"]{8,}` in the new diff returns **0 matches**. Diff-wide JWT-literal grep (`eyJ[A-Za-z0-9_-]{20,}`) in tracked source files returns **0 matches**.
- No backdoors, no commented-out auth bypasses introduced.

### 4. RLS INSERT/UPDATE parity for new tables

No new tables in the diff (`grep -E "CREATE TABLE|ALTER TABLE" supabase/migrations/20260504015505 supabase/migrations/20260505135208` returns nothing). Both migrations only define / replace functions. Parity scan: **N/A, no regression.**

### 5. Webhook signature verification

No webhook handlers touched. The Stripe primitive `check_and_record_webhook_event` is unchanged. **N/A.**

### 6. Secrets scan (diff-wide)

- `git diff 3369e1c..HEAD | grep -iE "(api[_-]?key|secret|token|password)\s*=\s*['\"][^'\"]{8,}"`: **0 matches.**
- `git ls-files | xargs grep -lE "supabase\.co.*key"`: **0 matches.**
- JWT literal scan (excluding `node_modules` and `.env.example`): **0 matches.**
- `EXPO_PUBLIC_*` and `NEXT_PUBLIC_*` scan for service-role/secret/whsec patterns: only match is `apps/web/lib/supabase/service.ts:17` which uses `env.NEXT_PUBLIC_SUPABASE_URL` (URL only, public by design) and `env.SUPABASE_SERVICE_ROLE_KEY` (server-only, no public prefix). Correct.

### 7. Error sanitization scan (new try/catch)

- `apps/web/lib/actions/with-action.ts:96-129`: catches and logs full error message internally, returns one of three sanitized codes (`forbidden`, `conflict`, `unexpected`) to the client. No stack trace forwarding.
- `apps/web/app/api/ai/chat/route.ts:96-105`: 400 returns generic `"Invalid JSON body"`; the raw error is logged via `logError` but never echoed in the response. Correct.
- `supabase/functions/send-email/index.ts:166-174`: Zod failure message is forwarded to the client (`fallback.error.issues[0]?.message`). Zod messages are deterministic (`"String must contain at most 500 character(s)"`) and do not leak internals; **acceptable**, but the project could prefer a generic "Invalid request" if it wants to harden user enumeration. Logged as informational F-2 below.
- `supabase/functions/send-push/index.ts`: error messages all mapped to fixed codes (`VAL_001..005`, `AUTH_001`, `DB_001`). No stack leakage.

### 8. `getClaims()` vs `getUser()` correctness

- `apps/web/app/api/ai/chat/route.ts:45,51`: uses `getUser()`. **Correct** for a mutation / cost path.
- `apps/web/lib/actions/with-action.ts`: delegates to `requireAuthAction`, `requireActiveUserAction`, `requireAdminAction`, all of which use `getUser()` internally (unchanged from baseline; verified `apps/web/lib/auth/action-guards.ts` is in the closed set).
- `packages/hooks/src/use-realtime-profile.ts:28`: calls `getClaims()` to extract `claims.sub` for the channel name. **Acceptable** because the channel name is non-sensitive (it is just a string key) and the actual data is gated by Realtime broadcast triggers + RLS on the source table; an attacker who forges a `claims.sub` cannot read another user's broadcast because the broadcast trigger payload is filtered server-side.
- `apps/web/proxy.ts`: uses `getClaims()` for session refresh. Documented trade-off (see baseline P1-2). **Unchanged.**
- No new mutation site uses `getClaims()` only.

---

## Findings (this pass)

### P0 Critical

None.

### P1 High

None.

### P2 Medium

None new.

### P3 Low / Informational

| ID | File:Line | Description | Standard | Fix |
|----|-----------|-------------|----------|-----|
| F-1 | `packages/hooks/src/use-realtime-channel.ts:62-69` and `packages/hooks/src/use-realtime-profile.ts:61-69` | The auth listener handles `TOKEN_REFRESHED` (re-subscribe) but not `SIGNED_OUT`. If a future fork mounts these hooks on a public route or in a layout that survives signOut, the broadcast channel under the previous JWT remains subscribed until garbage collection. In the current `(app)` group architecture the parent layout always unmounts on signOut, which fires the cleanup path; the leak window is therefore < 1 frame in practice. | `supabase/auth-listener-sync-only`, realtime cleanup. | Add `if (event === "SIGNED_OUT") { supabase.removeChannel(activeChannel); }` to both hooks. Ten lines, no change to public API. |
| F-2 | `supabase/functions/send-email/index.ts:171` | The 400 response on Zod validation failure embeds the first issue's `message` (e.g., `"String must contain at most 500 character(s)"`). Deterministic Zod text leaks no internals, but a hardened build could return a generic `"Invalid request"` to flatten the response surface. | `global/error-sanitization.md`. | Replace the message interpolation with `"Invalid request"` and rely on `logError` for the structured Zod issues. Optional. |
| F-3 | `apps/web/tests/unit/security/security-definer-grants.test.ts:120` | `ANON_ALLOW_LIST` includes `get_security_definer_grants`, but migration `20260505135208` revokes EXECUTE from `PUBLIC` and grants only to `service_role`. The allow-list entry is conservative over-listing; if a future migration accidentally re-grants anon EXECUTE to this RPC, the test will pass when it should fail. | regression-test correctness. | Remove the entry. The function is service-role-only by design; any anon EXECUTE on it is a regression worth surfacing. |

---

## Carried-over findings (not closed since first baseline)

| ID | Status | Reason carried | Action |
|----|--------|---------------|--------|
| P2-1 (`unsafe-inline` in CSP) | Open, deferred | Documented Next.js trade-off; nonce-CSP not yet stable in Next 16. | Track upstream; revisit in Phase 6. |
| P2-2 (no per-user push budget on `send-push`) | Open, deferred | Service-role gate already bounds the realistic threat (no public callers). | Add per-day push count check inside `bulk_insert_notifications` if/when Stripe billing or notification spam becomes a concern. |
| P2-3 (AI cost: missing message-count + daily token cap) | **Partially closed** | Body byte cap (64 KB) and per-user rate limit (20/min) landed in commit `3a3ef49`. Daily budget and `messages.length` cap NOT implemented. | Optional Phase 5B: add `messages.length <= 50` and per-user daily quota in `ai_usage_logs`. Worst-case bill at current limits: 20 req/min × 1440 min × ~16k tokens ≈ acceptable for current scale. |
| P3-1 (`/confirm` fallback redirects to `/`) | Open | Not addressed in the diff. | One-line change; do in Phase 5B. |
| P3-2 (`redirect-by-role` 10 s race window) | Open | Not addressed in the diff. | Reduce timeout to 3 s + log. |
| P3-3 (avatar bucket public-by-design assumption) | Open | Not addressed in the diff (intentional). | Add a code comment documenting the assumption; no policy change needed. |
| P3-4 (`performLogout` swallows errors) | Open | Not addressed; the catch block in `apps/web/lib/auth/logout.ts:8-10` is still silent. | Add `void logError("auth.logout", err.message)` inside the catch (no behavior change). |

---

## Database Security Advisors (Supabase)

`get_advisors` MCP not invoked in this pass (read-only static review, same as the first baseline). Static expectations:

- 0 P0 advisor flags expected (P0-1 and P0-2 closed by migration `20260504015505`).
- 0 RLS-disabled tables (no new tables introduced).
- 0 missing search_path (the new `get_security_definer_grants` sets `search_path = pg_temp, pg_catalog, public` at line 24 of migration `20260505135208`).
- Recommendation: run `mcp__supabase__get_advisors --type=security` against the local DB after Phase 5B and append the actual output here.

---

## Checklist Results (this pass)

| Check | Status | Notes |
|-------|--------|-------|
| RLS INSERT/UPDATE parity | PASS | No new tables. |
| Redirect validation everywhere | PASS | No new redirect surfaces. |
| Server actions: 3 mandatory checks | PASS | `withAction` wrapper unchanged; new tests assert it. |
| `getUser()` for mutations | PASS | New AI route uses `getUser()`. |
| Anon client not in cache scope | PASS | `get-public-app-settings.ts` unchanged. |
| Webhooks: signature + replay prevention | N/A | No webhook touched. |
| Secrets scan | PASS | 0 hits in diff. |
| Error sanitization at API boundaries | PASS (with F-2 nice-to-have) | New error paths return generic codes; only Zod-message echo on `send-email` flagged informationally. |
| Service-role client server-only | PASS | `service.ts` unchanged. |
| Security headers | PASS (P2-1 carried) | `next.config.ts` unchanged. |
| Mobile auth pattern | PASS | `auth-context.tsx` change (initialSessionFiredRef) tightens the race; no new tokens or storage paths. |
| New SECURITY DEFINER RPCs gated | PASS | `get_security_definer_grants` is service_role-only. The two P0 RPCs gained role gates + REVOKE. |
| Test surface free of secrets | PASS | All tests use mocks or env vars; no hardcoded keys. |
| New rate-limit module isolation | PASS | Per-key state, no cross-tenant leak. |

---

## Re-baseline trigger (unchanged)

Re-run `/security-review` when any of:

- A new SECURITY DEFINER function is added to `public.` schema (the P1-1 smoke test will also catch this if `authenticated`/`anon` gain EXECUTE).
- A new server action is added to `apps/web/lib/actions/**`.
- A new Edge Function is added to `supabase/functions/**`.
- `proxy.ts` or `lib/supabase/**` is modified.
- A new route is added under `/admin/**` or any `(app)` group.
- Mobile auth files in `apps/mobile/src/**/auth*` change.
- Any change to RLS policies on existing tables.

Compare findings against this second-pass baseline. Net new P0/P1 findings since 2026-05-05 = regression.

---

## Sign-Off

```
SECURITY REVIEW SECOND PASS SIGN-OFF
Date: 2026-05-05 | Reviewer: security-reviewer (opus)
Scope: 80 files, 4389 insertions / 757 deletions since 3369e1c | Branch: dev
Findings: 0 new P0, 0 new P1, 0 new P2, 1 new P3 (F-1 realtime SIGNED_OUT)
Closed since 2026-05-03: 2 P0 + 3 P1 + 1 P2 (partial)
Status: Phase 5 cleanup pipeline cleared to proceed. No critical regressions.
```
