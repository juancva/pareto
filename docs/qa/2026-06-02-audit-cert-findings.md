# Audit Certification — Consolidated Findings (web + backend)

**Date:** 2026-06-02
**Goal:** Zero actionable bugs (incl. nice-to-have) before sending the template to a senior dev auditor who will fork + maintain + extend it. Mobile deferred.
**Method:** 8 discovery streams — baseline suite run, 6 read-only reviewers (security, code, db, frontend, edge-cases, architecture), test-audit, find-dead-weight, TestSprite (15 TCs), web-qa Lighthouse.

## Headline

The template is **genuinely well-hardened** (staff-grade). Security: 0 critical/0 should-fix, all surfaces CLEAN. TestSprite: 13/15 PASS, **0 real bugs** (2 non-pass are confirmed suite-contamination artifacts). The actionable list below is small and dominated by a11y polish + sibling-drift consistency fixes — exactly the long tail a "zero even nice-to-have" bar targets.

Counts: **2 critical · 14 should-fix · ~12 nice-to-have · 13 test-coverage gaps** (gaps are missing tests, not bugs).

---

## CRITICAL (2) — a11y, both real

| ID | Finding | Location | Fix |
|----|---------|----------|-----|
| FE-C1 | `EditUserDialog <form>` lacks `noValidate`; native browser validation competes with the custom `aria-invalid`+`role="alert"` pattern, blocking submit without announcing the live region (SR users). | `apps/web/components/admin/edit-user-dialog.tsx:259` | Add `noValidate` to the `<form>`. |
| FE-C2 | "Mark all read" button is ~24px tall (`h-auto px-2 py-1`), below touch-target minimum; project uses `min-h-11` elsewhere. | `apps/web/components/notifications/notification-list.tsx:103-104` | Drop `h-auto px-2 py-1`, let `size="sm"` set height (or `min-h-11`). |

---

## SHOULD-FIX (14)

### Code / correctness
- **C1** `adminUsersQueryOptions` assigns pagination fields without `?? 0` fallback → `NaN`/`undefined` in UI if envelope is partial. Sibling factories use `?? 0`. — `packages/hooks/src/queries/admin-users.ts:140-142`

### DB / realtime
- **D1** `user_files` soft-delete (`UPDATE deleted_at`) makes the row fall out of the SELECT policy (`deleted_at IS NULL`), so the realtime UPDATE event is dropped for subscribers → UI stays stale until manual refetch. — `soft_delete_user_file` (squashed_baseline.sql:2308). **VERIFY** the consuming UI depends on realtime; if so, add a broadcast trigger (pattern: `broadcast_profile_change`) or document the gap. cita: `supabase/realtime-by-default`.

### Edge cases (sibling drift)
- **EC1** `errors.ts` does not map ERRCODE `40001` (concurrent_modification) → any future RPC raising the project's concurrency code shows generic "Something went wrong" + silent lost-update. Today only `upsert_legal_page` raises it and it bypasses `toAppError`, so no live bug, but the mapper is the SSoT the next dev trusts. — `packages/db/src/errors.ts:35`. Add `"40001": "This record was changed by someone else. Reload and try again."`
- **EC2** `get_my_notifications` lacks the `p_page := GREATEST(p_page,1)` clamp that `get_admin_users` has → `page=0` produces a negative OFFSET error. UI hardcodes page=1 today; drift flag. — squashed_baseline.sql `get_my_notifications`.

### Frontend a11y + metadata
- **FE-S1/S2/S3** Missing/incomplete page metadata: `admin/page.tsx` (none), `portal/page.tsx` (none), `legal/page.tsx` (no description/openGraph). Rule exempts only `(auth)`. — add `metadata` (redirect pages: `{ robots: { index: false } }` min).
- **FE-S4** `ChangePasswordDialog <form>` lacks `noValidate` while sibling `ChangeEmailDialog` has it (drift; double-validation risk in Safari). — `change-password-dialog.tsx:128`
- **FE-S5** `AuditLogDetailSheet` before/after `<pre>` region labeling: SRs read "Before, code, {…}" without context. — add `role="region"` + full `aria-label`. — `detail-sheet.tsx:148-170`
- **FE-S6** `NotificationItem` button accessible name is only the title; read-state + action not announced (also fixes FE-S7 color-only unread dot). — add `aria-label` incl. "(unread, click to mark as read)". — `notification-list.tsx:38,67-69`
- **FE-S8** Navbar desktop auth buttons use `size="sm"` (h-8, 32px) < `min-h-11`. — `marketing/navbar.tsx:113-118`

### Web-qa (Lighthouse) a11y + SEO
- **WQ1** CTA section contrast 4.38:1 < WCAG AA 4.5:1 (`text-muted-foreground` on `bg-accent`). — use `text-accent-foreground` or darken token. — `components/marketing/cta11.tsx`
- **WQ2** `auth-split-layout` logo link `aria-label="Go to homepage"` mismatches visible text "Pareto" (WCAG 2.5.3 Label in Name); affects /login + /sign-up. — remove aria-label or include visible text. — `components/auth/auth-split-layout.tsx:14,33`
- **WQ3** `/legal/terms` h1→h3 heading jump (seed content uses `<h3>` for sections). — change seed content to `<h2>`. — `supabase/seed.sql:271+`
- **WQ4** `llms.txt` missing/malformed (CLAUDE.md + `frontend/ai-seo-aeo-basics` require it); Agentic Browsing score 67 sitewide. — create `apps/web/public/llms.txt` (H1 + description + links).

### Test infrastructure (found in baseline run)
- **F-002** E2E `afterEach` hooks rely on vitest's 10s default hook timeout, but agent-browser commands time out at 15s → 3/5 e2e specs fail on teardown (bodies pass; confirmed with `--hookTimeout=40000`). — set explicit `hookTimeout` for E2E in `apps/web/vitest.config.ts` (or per-spec). Real suite-reliability defect an auditor would hit.

### Architecture (borderline vs "no CI gates" decision)
- **AR-S1** `.dependency-cruiser.cjs` + `depcruise:check` exist but never run in CI → the deps-inward guardrail is voluntary; first fork that imports `apps/*` into `packages/*` won't be stopped. — add `pnpm depcruise:check` to `web-ci.yml` + explicit `packages→apps forbidden` rule. **NOTE:** adding a CI step brushes the user's "don't touch CI gates" decision; surface for explicit go/no-go.

---

## NICE-TO-HAVE (~12) — the "zero even low-priority" tail

- **S1** (sec) `confirm_user_file` T3-5 comment overstates the gap (file ownership IS enforced; only target `p_entity_id` is not) — narrow the comment. — squashed_baseline.sql:615
- **S2** (sec) `anon` holds `GRANT ALL` on `profiles` (RLS neutralizes it, but least-privilege smell) — `REVOKE ALL ON profiles FROM anon` in a hardening migration. — squashed_baseline.sql:4846
- **C2** (code) `validatePassword` lacks the bcrypt 72-byte cap (only feeds the visual checklist; submit uses `passwordSchema` which has it) — JSDoc note. — `packages/validators/src/validate-password.ts:9`
- **C3** (code) `useUpdateProfile` has no `onError` while `useUpdateOrganizationName` does (asymmetry) — align (prefer neither; component handles). — `packages/hooks/src/use-profile.ts:32-62`
- **D2** (db) Purge functions: 5 near-identical copies — factor to `_purge_table(regclass, int)`. — `20260531232036_log_retention_purge.sql`
- **D3** (db) Purge DELETE not batched — fine for daily cadence; note for high-volume forks. — same file
- **D4** (db) `get_email_delivery_status` latent N+1 if a fork builds a listing that calls it per-row — LATERAL join. — email_events.sql:120
- **AR-n1** deps-inward rule is implicit in `.dependency-cruiser.cjs`; declare `packages→apps forbidden` explicitly (living doc).
- **AR-n2** `@pareto/ui` stub throws at runtime, not compile-time (ADR-0060 intentional; DX nit).
- **AR-n3** `use-server-synced-field` multi-user tradeoff lives only in JSDoc — consider `canonical-module-patterns.md` entry.
- **DW** (dead weight) safe-delete: `public/marketing/logos/{supabase,tailwind}-wordmark-dark.svg` (no consumers), `rollup` dev-dep in `packages/hooks`. verify-first: `useRealtimeProfile` has tests but is never mounted; `component-inventory.md`/`components.md` reference stale paths (`app/protected`, `components/login-form`); ADR-0012 lists missing `0003-multi-tenant-in-phase-one.md` (broken cross-ref); ADR-0034 superseded but not in `archive/`.
- **F-001** (env) Working-tree `node_modules` had drifted to `react@19.2.7` vs locked `19.2.0` (10 component suites failed). Self-heals with `pnpm install --frozen-lockfile`. A fresh fork is unaffected. Note in handoff.

---

## TEST-COVERAGE GAPS (13) — Fase 3 (missing tests, NOT bugs)

**P0 (4):** `otp-confirm` e2e (route has unit, no e2e); `api/auth/logout` route handler has no own unit test (only client wrapper); `rls-app-role-enforcement` integration covers only the restrictive side (standard can't read) — admin-positive-case untested; OAuth callback full happy-path e2e.

**P1 (7):** `lib/sanitize-html.ts` (DOMPurify) has **no test** — it is the only XSS guard on legal content (prioritize); `useMarkAllRead` (optimistic+rollback) untested; `send-email` EF (Deno) no test; `send-push` EF (Deno) no test; storage EFs lack Deno unit tests (only gated integration); portal/admin e2e redirects; `useRealtimeNotifications` behavior (cleanup on SIGNED_OUT, rebuild on TOKEN_REFRESHED, shared channel).

**P2 (2):** `/api/ai/chat` streaming e2e; `/error` page rendering.

Verdict (pareto-testing): **PARTIAL** — passes all CI gates; gaps are e2e/integration/EF-Deno, not naked critical logic.

---

## Confirmed CLEAN (not findings)
Auth (proxy, redirect, guards), RLS (14 tables, INSERT/UPDATE parity, FORCE, storage), SECURITY DEFINER RPCs (search_path, ownership, service_role gates), edge function signature/replay/dedup, API rate-limit/CORS/body-caps, secrets, realtime auth lifecycle, error sanitization allowlist, optimistic concurrency (legal 40001), last-admin/self-demote guards, welcome-email idempotency, entity-hook SSoT, cross-platform packages/, deep modules. Design tokens clean. Async states (loading/error/empty) covered.

## Deferred-by-design (document as known limitations, not bugs)
DEBT-016 (in-memory rate limiter → distributed at first multi-region), DEBT-017 (GDPR email anonymization → compliance forks), DEBT-018 (email-change e2e on CI Linux, non-blocking), CSP unsafe-inline (Next 16 upstream), ADR-0082 audit gap (hook mutations bypass TS audit layer), T3-5 (`confirm_user_file` target-entity ownership).
