---
TITLE: Architecture Second-Pass Review 2026-05-05
AI_CONTEXT: Phase 6A second-pass architecture audit after Phase 1.5 + 2 + 3 + 4 + 5 closures. Read-only. Validates the Phase 3 deepening landed deep (not just relocated complexity), checks Phase 5 new modules against the two-adapters rule, and re-grades the original 2026-05-03 baseline findings. Use to advance to Phase 6B (ADRs).
DEPENDENCIES:
  - docs/qa/baselines/2026-05-03-architecture-baseline.md
  - docs/qa/baselines/2026-05-05-phase-5-closure.md
  - docs/decisions/0078-phase-3-deepening-scope-trim.md
  - agent-os/standards/global/architecture-vocabulary.md
  - agent-os/standards/global/software-fundamentals.md
TECH: [global, nextjs, supabase, expo, monorepo]
---

# Blueprint Architecture Second-Pass 2026-05-05

Phase 6A read-only audit. Vocabulary: module / interface / depth / seam / adapter / leverage / locality. Baseline reference: `2026-05-03-architecture-baseline.md`. This pass measures whether the Phase 3-5 deepening succeeded (modules deeper, callers simpler, no leakage) and whether the new Phase 5 modules (`lib/security/`, `_shared/email-html.ts`) clear the two-adapters bar.

## 0. Diff vs first baseline

| Dimension | Baseline 2026-05-03 | Second pass 2026-05-05 | Movement |
|-----------|---------------------|------------------------|----------|
| Critical | 2 (C1 SSoT clients, C2 dead Edge proxy) | 0 net new | +0 / -2 closed |
| Should-fix | 7 (S1-S7) | 1 net new (SF-A: rate-limit drift), 3 baseline closed (S1, S2, S5), 4 documented as deferred (S3, S4, S6, S7 in ADR-0078) | -3 / +1 |
| Nice-to-have | 6 (N1-N6) | 1 net new (NTH-A: AdminUsersResponse type duplication), 2 baseline closed (N5, N6), 4 deferred in ADR-0078 (N1, N2, N3, N4) | -2 / +1 |
| Pre-existing | 3 | 1 (P1 packages/ui stub still loud-fail per ADR-0060) | -2 |
| Critical paths | C1 SSoT collision; C2 SA->EF proxy | None | resolved |
| Module count delta | n/a | -7 deleted (4 realtime hooks, posthog-client, column-meta, edge.ts) +2 added (rate-limit, email-html) | net -5 modules, higher depth |
| Standards drift | mild | none observed | improved |

Headline: **all 2 critical findings closed, 3 should-fix closed, 0 new critical introduced.** The Phase 3 consolidation (S1) and the Phase 5 hardening additions are architecturally clean. The four skipped items (S3, S4, S6, S7) remain deliberately open per ADR-0078 with explicit reopen criteria. Two new minor findings surface from Phase 5 work: a logic drift between two rate-limit copies (parallel evolution risk) and a duplicated TypeScript shape between the web shell and `@blueprint/hooks`.

## 1. Executive Summary

- **Phase 3 S1 deepened correctly.** `useRealtimeChannel` (76 LOC) replaces 4 near-clones (~140 LOC deleted). The interface stays small (3 props: `channel`, `event`, `invalidateKey`) while the implementation absorbed the auth-listener (TOKEN_REFRESHED re-subscribe, SIGNED_OUT teardown) and ref-stabilized the invalidate key so callers can pass a fresh array per render. Caller call sites went from a 30-line file each to a single hook call. Real depth, not relocated complexity.
- **Phase 3 S2 closed cleanly.** The pure-RPC query hooks (`useAdminUsers`, `useAppSettings`, `usePublicAppSettings`) live in `@blueprint/hooks`; the web shell re-exports them and keeps only the Server-Action-coupled mutations. Mobile admin TS errors are gone. `apps/web/lib/hooks/` is now exactly what it should be: web-coupled wrappers around Server Actions, plus utility hooks (`use-mobile`, `use-isomorphic-layout-effect`, `use-file-upload`, etc.). One small leak detected: an internal `AdminUsersResponse` interface is duplicated between the web shell and the package — see NTH-A.
- **Phase 3 C1 closed.** `apps/web/lib/supabase/client.ts` is gone; web callers now use `@blueprint/db` only. Verified: `ls apps/web/lib/supabase/` shows `anon.ts`, `proxy.ts`, `server.ts`, `service.ts` only. The five-client surface is justified by five real seams (browser via package + 4 Next-only adapters).
- **Phase 3 C2 closed.** `apps/web/lib/supabase/edge.ts` (the Server-Action proxy) is deleted.
- **Phase 5 new modules pass the two-adapters rule, with one caveat.** `apps/web/lib/security/rate-limit.ts` (Node) and `supabase/functions/_shared/rate-limit.ts` (Deno) are two real adapters at two real seams — justified. **But:** the Node copy evolved during the Phase 5B `/full-review-loop` (LRU-on-write, MAX_STORE_SIZE cap, `maybeCleanup`) while the Deno copy still has the original sweep. This is the failure mode the two-adapters rule warns about: parallel implementations drift. See SF-A.
- **`_shared/email-html.ts` is a clean single-runtime extraction.** 3 internal callers in `send-email/index.ts` (`baseLayout`, `buttonHtml`, `escapeHtml`, `safeUrl`); zero callers elsewhere. Centralizing XSS-critical primitives in one module is the right shape regardless of leverage count, because the failure mode is silent.
- **Test/migration relationship is NOT circular.** `get_security_definer_grants` filters its own result to `anon`/`authenticated` grantees only; it is itself granted `service_role` only, so it can never appear in its own output. Test calls it as service-role and never sees itself. Sound.
- **Standards vocabulary held.** ADR-0078 + Phase 5 closure doc use "module / seam / adapter / leverage / depth" consistently. The word "boundary" appears only in pre-existing comments and rule files (CLAUDE.md). No drift in the new artifacts.
- **Anti-patterns from baseline did NOT reappear.** No `uuid::text ILIKE` in any Phase 5 query. No Server Actions in API routes (`grep "use server" apps/web/app/api/` returns empty). API routes correctly use `supabase.auth.getUser()` (verified user state), not `getClaims()` (claims-only).

**Severity counts:** Critical 0 | Should-fix 1 | Nice-to-have 1 | Pre-existing 1.

## 2. Findings by Severity

### Critical

None.

### Should-fix

#### SF-A. Rate-limit logic drift between Node and Deno copies

- **Locations:**
  - `apps/web/lib/security/rate-limit.ts` (Node, 96 LOC) — has `MAX_STORE_SIZE = 10_000`, `maybeCleanup()` (size-triggered or time-triggered), and **LRU-on-access via `delete + set`** so an active counter re-anchors at the tail. Comment at line 78-80 documents that this is a deliberate flood-bypass mitigation.
  - `supabase/functions/_shared/rate-limit.ts` (Deno, 91 LOC) — has the original time-only `cleanup()` and **does NOT do LRU-on-access**. Counter tail-anchoring is missing.
- **Problem (vocab):** Two adapters at two seams (Node Route Handler runtime + Deno Edge Function runtime). Justified by runtime split. But the Node version evolved during the Phase 5B `/full-review-loop` to fix CRIT-1 (insertion-order eviction allowed flood-bypass) and the Deno version was not updated. The interface shape is identical; the implementations have diverged. Two adapters that started symmetrical now have asymmetric behavior under flood pressure.
- **Impact:** Today's send-email and send-push Edge Functions get rate-limited per IP with the older (non-LRU) algorithm. An attacker flooding the Edge Function with distinct IP keys can evict legitimate users' entries (the failure mode that motivated the Node fix). Severity is should-fix not critical because:
  1. The Edge Functions in question (`send-email`, `send-push`) have additional bounds (service-role bearer for send-push; small body size cap for send-email).
  2. The Map iteration order anomaly is mitigated by 60-second window expiry.
- **Phase 6 category:** **port** the LRU-on-access + MAX_STORE_SIZE logic from Node to Deno (or extract a shared algorithm to a runtime-agnostic module — but this introduces a TS module that both runtimes import, which adds bundling complexity that is not Pareto worth it for 3 callers).
- **Recommendation:** copy-port the logic from `apps/web/lib/security/rate-limit.ts:64-95` to `supabase/functions/_shared/rate-limit.ts:60-83`. Add a comment in BOTH files: "If you change one, port to the other; the two-adapters rule applies." This is a one-time fix; the comment is the long-term defense against re-drift.
- **Leverage:** 3 Edge Function callers (`send-email`, `send-push`, future) on the Deno side; 1 Route Handler caller (`ai/chat`) on the Node side. The fix unblocks parity for forks who add a fourth Edge Function.

### Nice-to-have

#### NTH-A. `AdminUsersResponse` interface duplicated across web shell and `@blueprint/hooks`

- **Locations:**
  - `packages/hooks/src/use-admin-users.ts:43` — internal `AdminUsersResponse` (the canonical shape returned by the `get_admin_users` RPC).
  - `apps/web/lib/hooks/use-admin-users.ts:19` — separate `AdminUsersResponse` declared in the web shell. Used at line 45 to type the optimistic-cache write in the deactivate/reactivate mutations.
- **Problem (vocab):** SSoT violation. The package owns the query hook and the response shape. The web shell needs the shape only to type a `getQueriesData<AdminUsersResponse>` call, but it re-declares the interface inline instead of importing it. If the package's RPC contract grows a field (e.g., `lastSignInAt`), the package type updates but the web shell does not, and the optimistic-cache update silently strips the new field on every mutation.
- **Impact:** Latent. No bug today. Drift risk.
- **Phase 6 category:** **export** `AdminUsersResponse` from `packages/hooks/src/use-admin-users.ts`, **import** it in the web shell. One-line change in each file.
- **Leverage:** 1 caller today; the win is preventing future divergence.

### Pre-existing (informational)

#### P1. `packages/ui` intentional stub (ADR-0060)

Unchanged from baseline. Loud-fail at `packages/ui/src/index.ts` is documented as a deliberate signal that token-sharing happens via `packages/config/tailwind/tokens.ts`, not a real component package. Leave-alone.

## 3. Validation of Phase 3 Deepening (Pocock interface check)

| Phase 3 candidate | Module before | Module after | Interface check | Implementation check | Verdict |
|-------------------|---------------|--------------|-----------------|----------------------|---------|
| **S1: Realtime hooks** | 4 files * 30-50 LOC, 1 invariant per file | `useRealtimeChannel` 76 LOC | 3 props (`channel`, `event`, `invalidateKey`). Trivial to read. | TOKEN_REFRESHED re-subscribe + SIGNED_OUT teardown + ref-stabilized invalidate key. Real complexity hidden behind the small interface. Two intentionally-out-of-scope cases (`useRealtimeProfile`, `useRealtimeNotifications`) documented in JSDoc. | **DEEP.** Real deepening. Caller call sites compress from a 30-line file each to a single hook call. The depth/leverage ratio improved measurably. |
| **S2: Hook extraction** | `apps/web/lib/hooks/{use-admin-users,use-app-settings}.ts` mixed pure-RPC queries with Server-Action mutations | Pure queries in `packages/hooks/`; web shell re-exports + keeps only Server-Action mutations | Caller import path unchanged (`@/lib/hooks/use-admin-users`). Mobile gets clean access (`@blueprint/hooks`). | Web shell contains only what *requires* `next/`-coupled deps (`logAdminAction`, `upsertAppSettingAction`). Package is universal. | **CLEAN.** Mobile parity unblocked (mobile admin TS errors closed). The carve is now a real seam, not an artificial one. Minor SSoT issue noted in NTH-A. |
| **S5: Pagination split** | One 66 LOC module mixing offset (deep) + cursor helpers (shallow) | Offset stays in `pagination-pages.ts`, cursor helpers inlined into `cursor-pagination.tsx` | Locality wins. Cursor helpers are tested next to their only caller (`cursor-pagination-helpers.test.ts`). | Offset module's 30 LOC algorithm preserved untouched. | **DEEP.** Locality > reuse when reuse never materialized. |
| **N5: posthog-client delete** | 7 LOC indirection + index.ts | 0 LOC; index.ts imports `posthog-js` directly | One fewer module to learn. | Dynamic-import gating in `index.ts` preserved (the bundle-split invariant survives). | **CLEAN.** Two-adapters rule correctly applied: one SDK = no port = no wrapper. |
| **N6: column-meta inline** | 9-line helper in its own file | Inlined into `data-table.tsx` | n/a | n/a | **CLEAN.** |
| **C1: SSoT client** | 2 modules, 1 interface | 1 module (`@blueprint/db`) | All web files now use the same export. | n/a | **CLEAN.** Verified: `ls apps/web/lib/supabase/` returns 4 files, none of them `client.ts`. |
| **C2: dead Edge proxy** | 94 LOC, zero callers | deleted | n/a | n/a | **CLEAN.** |

**Net Phase 3 result:** zero shallow modules introduced; net 5 modules removed (4 realtime hooks + posthog-client + column-meta + edge.ts, minus 1 added: useRealtimeChannel). Median module depth increased without flattening any of the deep modules already in place.

## 4. Phase 5 New Modules: two-adapters rule check

| Module | LOC | Adapters | Verdict |
|--------|-----|----------|---------|
| `apps/web/lib/security/rate-limit.ts` | 96 | Node runtime (Vercel Fluid Compute) | Justified: pairs with `_shared/rate-limit.ts`. Two real runtimes. |
| `supabase/functions/_shared/rate-limit.ts` | 91 | Deno runtime (Edge Function) | Justified: same as above. **But:** see SF-A — the two adapters have diverged in implementation, breaking the symmetry that justified the split. |
| `supabase/functions/_shared/email-html.ts` | 47 | Deno runtime (single) | Justified despite single-runtime + 3 internal callers. The XSS-critical nature (escape, safeUrl, button render) means inlining the helpers in each template is a recurring foot-gun risk. Centralizing the primitives in one module is the right shape regardless of leverage count. The "two adapters or no extract" heuristic does not apply when the cost of getting it wrong is silent XSS. |
| `supabase/migrations/20260505135208_security_definer_audit_rpc.sql` + `apps/web/tests/unit/security/security-definer-grants.test.ts` | 18 SQL + 240 TS | n/a | **Sound.** The audit RPC is granted `service_role` only and filters its own output to `anon`/`authenticated` grantees. The test calls the RPC as service-role; the RPC's own grant cannot appear in its result, so the assertion is well-founded. Not circular. |

## 5. SSoT and dependency-direction checks

| Check | Result |
|-------|--------|
| `packages/` imports from `apps/`? | No code imports. Two doc/comment references (`packages/config/tailwind/tokens.ts:4`, `packages/hooks/src/use-legal-pages.ts:10`) name `apps/web/...` paths in comments only. No runtime dependency. **Pass.** |
| `apps/web/` imports from `apps/mobile/`? | One occurrence in a comment inside `apps/web/app/(app)/portal/_examples/server-action-form.tsx:8` (an example file describing the Edge-Function-vs-Server-Action decision). No runtime dependency. **Pass.** |
| `lib/security/rate-limit` callers | One: `apps/web/app/api/ai/chat/route.ts`. Correctly placed at the API gateway, not inside Server Actions or RPCs. No mis-coupling. **Pass.** |
| MAX_BODY_BYTES constant | Declared three times (`ai/chat/route.ts:44 = 64_000`, `send-email/index.ts:76 = 64_000`, `send-push/index.ts:36 = 256_000`). The two `64_000` literals match by accident; `send-push` has a justified higher cap (bulk push payload). Two-adapters rule: yes, but the 64_000 collision invites drift if one route doubles its cap and the other does not. **Nice-to-have:** consider exporting `BODY_CAP = { CHAT: 64_000, EMAIL: 64_000, PUSH: 256_000 }` from a shared constants file later if a fourth API surface lands; not worth refactoring three callers today. |
| `getClaims()` for mutations? | All API route handlers call `supabase.auth.getUser()` (verified user state). All Server Actions go through `withAction` -> `requireActiveUser` (also `getUser()`-based). Layouts use `getClaims()` only for read-side gating. **Pass.** |
| Server Actions in `app/api/`? | None. `grep "use server" apps/web/app/api/` empty. **Pass.** |
| `uuid::text ILIKE` in new SQL? | None in the Phase 5 migrations. **Pass.** |

## 6. Standards drift check

Read `agent-os/standards/global/architecture-vocabulary.md` and `software-fundamentals.md`. Reviewed ADR-0078, Phase 5 closure doc, and the Phase 3-5 commit messages.

| Term | Permitted | Status |
|------|-----------|--------|
| module | yes | used consistently in ADR-0078 and second-pass doc |
| seam | yes | "real seam" appears in ADR-0078 §S6 reasoning ("one platform with one caller is not a real seam"); used correctly |
| adapter | yes | "two adapters rule" cited in ADR-0078 reopen criteria |
| leverage | yes | every skipped item in ADR-0078 quantifies leverage |
| depth | yes | "deepened" used as the success criterion in commit messages |
| boundary | flagged for replacement | appears in `CLAUDE.md` and pre-existing rule files (out of scope for this audit). Does NOT appear in any Phase 3-5 commit message, ADR-0078, or the Phase 5 closure doc. **No drift.** |
| service | flagged for replacement | appears in code names (e.g., `service.ts` for the Supabase service-role client) but those are existing identifiers, not architectural prose. No drift. |
| API | flagged for replacement | appears as the technical term ("API route") which is unambiguous in Next.js context. No drift in architectural reasoning. |

**Verdict:** Phase 3-5 artifacts use the prescribed vocabulary. No corrective action needed.

## 7. Forkable baseline check

The Phase 5 closure doc lists 7 hardening properties. Audited each for "fork can extend without modifying":

| Property | Extension point | Verdict |
|----------|-----------------|---------|
| Rate-limit per route | `checkRateLimit(key, config)` accepts arbitrary key + config | Forks add new routes by importing the function. **Open.** |
| Body-cap per route | Per-route literal | Forks set their own cap per route. **Open.** |
| Zod schema validation | Per-route schema | Standard Zod + `safeParse`. **Open.** |
| `_shared/email-html.ts` primitives | `escapeHtml`, `safeUrl`, `buttonHtml`, `baseLayout` exported | Forks add new templates by composing helpers. **Open.** |
| SECURITY DEFINER allow-list | `AUTHENTICATED_ALLOW_LIST` + `ANON_ALLOW_LIST` Sets in test | Forks add their own RPCs and update the allow-list with a comment. **Open with mild friction:** the allow-list lives in `apps/web/tests/...`; a fork that splits to a different test layout must move the file. Document this in the fork-checklist. |
| Audit RPC | `get_security_definer_grants()` is service-role only | Forks inherit the RPC and the test together. **Open.** |
| `useRealtimeChannel` | 3-prop call | Forks wire new realtime entities with one line. **Open.** |

**Verdict:** Forks inherit a hardened baseline AND clean extension points. No fork hits a hard-coded customization or a private surface they need to fork to extend.

## 8. Original baseline status

| Original ID | Severity | Status | Reason |
|-------------|----------|--------|--------|
| C1 (SSoT clients) | Critical | Closed in `b0480d8` | Verified: `apps/web/lib/supabase/client.ts` deleted; web uses `@blueprint/db` |
| C2 (dead Edge proxy) | Critical | Closed in `b0480d8` | Verified: `edge.ts` deleted |
| S1 (realtime hooks) | Should-fix | Closed in `9d173bd` | `useRealtimeChannel` deep, 3-prop interface |
| S2 (hook leakage) | Should-fix | Closed in `091c96d` | Pure-RPC hooks in `@blueprint/hooks`; web shell re-exports |
| S3 (admin/utils mixed) | Should-fix | Open, deferred per ADR-0078 | Marginal leverage; reopen if 4th admin surface lands |
| S4 (auth/ flat dir) | Should-fix | Open, deferred per ADR-0078 | Each small file has 1-3 callers; merging would force test rewrites for cosmetic locality |
| S5 (pagination split) | Should-fix | Closed in `86c96a6` | Cursor helpers collocated with caller |
| S6 (string-validation) | Should-fix | Open, deferred per ADR-0078 | Zero mobile callers; one-platform = no real seam |
| S7 (storage parallel) | Should-fix | Open, deferred per ADR-0078 | Pareto deferral; reopen on path-scheme drift or 3rd storage feature |
| N1 (admin/server-actions) | Nice-to-have | Open, deferred per ADR-0078 | Single caller; ADR-0077 already locks the policy |
| N2 (audit/types name) | Nice-to-have | Open, deferred | Cosmetic |
| N3 (marketing two audiences) | Nice-to-have | Open, deferred | Comment guard in place; small benefit |
| N4 (notifications wrapper) | Nice-to-have | Open, deferred | Single caller; would be premature port |
| N5 (posthog-client) | Nice-to-have | Closed in `a61bafe` | Indirection deleted |
| N6 (column-meta) | Nice-to-have | Closed in `3a0f8b6` | Inlined into caller |

10 of 13 original findings actioned (4 closed, 6 deliberately deferred with reopen criteria recorded in ADR-0078). 3 nice-to-have items remain genuinely open (the deferred N1, N2, N3, N4); ADR-0078 explicitly records that they are open by Pareto choice, not by oversight.

## 9. Net new findings (this pass)

| ID | Severity | Description | Suggested Phase 6 action |
|----|----------|-------------|--------------------------|
| SF-A | Should-fix | Rate-limit logic drift between Node and Deno copies | Port LRU-on-access + MAX_STORE_SIZE from Node to Deno; add cross-reference comments in both files |
| NTH-A | Nice-to-have | `AdminUsersResponse` interface duplicated between web shell and `@blueprint/hooks` | Export the interface from the package; import it in the web shell |

## 10. ADR Recommendations (top 3 for Phase 6B)

These are the load-bearing decisions from Phase 3-5 that Phase 6B should record so future work does not re-litigate them:

1. **ADR proposed: "Realtime hooks: one deep `useRealtimeChannel`, two intentional exceptions."** Records why `useRealtimeProfile` (user-scoped) and `useRealtimeNotifications` (postgres_changes) stay separate from the consolidated hook. Without this ADR, a future "consolidate everything" sweep will try to merge them and break the user-scope invariant. Sources: ADR-0078 §S1 entry, JSDoc in `useRealtimeChannel`, commit `9d173bd`.
2. **ADR proposed: "Two-adapters rule for runtime-split utilities (rate-limit, email helpers)."** Records the policy: two real runtimes (Node + Deno) justify two parallel modules; single-runtime extraction is justified only when the failure mode is silent (XSS) or the caller count is high. Includes the maintenance rule "if you change one adapter, port to the other immediately or update the cross-reference comment". Sources: SF-A finding, ADR-0078 reopen criteria, Phase 5 closure doc §B-2.
3. **ADR proposed (or update ADR-0059): "Hook ownership boundary: pure-RPC hooks in `@blueprint/hooks`; Server-Action-coupled mutations in `apps/web/lib/hooks/`; web shells re-export package hooks for caller stability."** Locks the carve that closed S2. Without it, a future addition will repeat the original mistake (mixing query + mutation in the web shell). Sources: ADR-0078 §S2, commit `091c96d`, second-pass §3.

## 11. What is done well

- The Phase 3 deepening commits all came with caller updates in the same commit (rule `update-callers-in-same-commit`). Reviewer can verify behavior preservation in one diff.
- ADR-0078's "Skipped" section is the model for documented Pareto deferrals: each entry records leverage measured + rule fired + explicit reopen criterion. This is the artifact future sessions need to avoid re-debating closed questions.
- The Phase 5 cleanup pipeline (`/simplify` -> `/full-review-loop` pass 1 -> pass 2) caught a critical (insertion-order eviction flood-bypass) that the simpler review pipeline would have missed. The rate-limit module's depth grew during this loop, which is exactly what the cleanup pipeline is for.
- The audit RPC + smoke test design (P1-1 closure) is a model of "test through the interface". The test does not introspect `pg_proc` directly; it goes through a service-role-only RPC, which is the same surface a future ops tool would use. Interface IS the test surface, applied correctly.
- The `_shared/email-html.ts` extraction is the right call for an XSS-sensitive primitive even at low caller count; this is the principled exception to the leverage-floor rule.

---

**Verdict:** **APPROVE.** Zero new critical findings. Phase 6A architecture lens passes — advance to `/test-audit` and Phase 6B (ADRs). Two minor non-blocking findings (SF-A rate-limit drift, NTH-A type duplication) suggested for Phase 6 cleanup or carry-forward. Median module depth measurably improved over the 2026-05-03 baseline; the four deliberately-deferred items remain open under documented reopen criteria, not as oversights.
