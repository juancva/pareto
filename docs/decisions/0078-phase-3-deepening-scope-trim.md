---
TITLE: Phase 3 Deepening Scope Trim (Architecture Overhaul 2026-05)
AI_CONTEXT: Records the closure decision for Phase 3 of the Blueprint architecture overhaul. Seven of the thirteen candidates from the 2026-05-03 architecture baseline were skipped under the leverage-and-anti-fragmentation gate. Read this ADR before reopening any of the skipped items so the prior reasoning does not get re-litigated.
DEPENDENCIES:
  - docs/qa/baselines/2026-05-03-architecture-baseline.md
  - agent-os/standards/global/software-fundamentals.md
  - agent-os/standards/global/architecture-vocabulary.md
  - agent-os/standards/global/staff-grade-pareto.md
TECH: [global, nextjs, supabase, expo, monorepo]
---

# ADR-0078: Phase 3 Deepening Scope Trim

**Status:** Accepted
**Date:** 2026-05-05
**Deciders:** juancva (project owner), Claude (executing the walrus plan)
**Plan:** `~/.claude/plans/planea-como-mejoramos-para-luminous-walrus.md`

## Context

Phase 3 of the architecture overhaul ("`/improve-codebase-architecture` full-sweep") identified 13 candidates in the architecture baseline (`docs/qa/baselines/2026-05-03-architecture-baseline.md`):

- Critical: C1, C2
- Should-fix: S1, S2, S3, S4, S5, S6, S7
- Nice-to-have: N1, N2, N3, N4, N5, N6

The plan declared an explicit `0-candidates exit` and a leverage-aware gate ("abortar candidato si leverage <3 callers o si two adapters rule no se cumple"). It also limited the phase budget to 5-7 days, biased toward the highest-impact deepenings.

This ADR records the closure decision: 6 candidates were deepened in commits, 7 were skipped with the rationale captured here so future sessions do not re-debate them.

## Decision

### Deepened (6 commits in `dev`)

| ID | Commit | Outcome |
|----|--------|---------|
| C1 | `b0480d8` | Closed SSoT collision on web Supabase browser client (deleted `apps/web/lib/supabase/client.ts`, callers point at `@blueprint/db`). |
| C2 | `b0480d8` | Deleted dead `apps/web/lib/supabase/edge.ts` (Server-Action proxy with zero callers, violated `backend-layer-selection` Trigger D). |
| N5 | `a61bafe` | Removed `lib/observability/posthog-client.ts` indirection (one-line wrapper, leverage <3). |
| N6 | `3a0f8b6` | Inlined `columnMetaResponsiveHideClass` (9-line helper at one callsite). |
| S5 | `86c96a6` | Split `pagination-pages.ts` (kept `getOffsetPaginationItems`, dropped 1-line cursor helpers). |
| S1 | `9d173bd` | Collapsed 4 broadcast realtime hooks into `useRealtimeChannel({ channel, event, invalidateKey })`. |
| S2 | `091c96d` | Extracted pure-RPC query hooks (`useAdminUsers`, `useAppSettings`, `usePublicAppSettings`) to `packages/hooks/`. Resolved 2 mobile TS errors. |

### Skipped (this ADR)

The seven items below were declined under the leverage-and-anti-fragmentation gate. Each entry records: the leverage we measured, the rule that fired, and the condition that would reopen the decision.

#### S3. `lib/admin/utils.ts` mixes 3 unrelated badge helpers

- **Leverage:** 3 callers (right at the threshold).
- **Skip rule:** marginal leverage + cosmetic concern. The three mappers are pure functions with no shared mutable state; the file name `utils` is the smell, not the code. Renaming to `badge-variants.ts` saves zero runtime complexity.
- **Reopen if:** a fourth admin display surface lands AND a future change touches one of the three mappers. At that point either rename + co-locate per component, or extract to typed maps under `lib/audit/`.

#### S4. `lib/auth/` flat directory of 9 modules

- **Leverage:** 14 unique caller imports across 5 small files.
- **Skip rule:** 4 of the 9 files are already deep (`guards.ts` 101 LOC, `action-guards.ts` 78 LOC, `server-actions.ts` 78 LOC, `use-auth-form.ts` 72 LOC) and stay as-is. The remaining 5 small files (`logout.ts` 11 LOC, `login-reasons.ts` 11 LOC, `consent-config.ts` 18 LOC, `redirect-by-role.ts` 28 LOC, `redirect.ts` 29 LOC) each have 1-3 callers. `redirect.ts` is fully covered by `auth/redirect.test.ts` already; merging it into a `client-flow.ts` would force a test rewrite for a cosmetic locality win. Two-adapters rule does not justify a port.
- **Reopen if:** a sixth auth file lands AND adds a sixth distinct caller, OR if redirect logic gains a second platform-specific branch (real seam emerges).

#### S6. `validation/string-validation.ts` (extract to `packages/validators`)

- **Leverage:** 1 web caller today; zero mobile callers (mobile schemas do not yet need `trimmedString` / `nonWhitespaceString`).
- **Skip rule:** the recommendation was "would unlock mobile parity", but mobile has no current consumer asking for it. Two-adapters rule: one platform with one caller is not a real seam.
- **Reopen if:** a mobile Zod schema needs the helpers (real second adapter), at which point extract in the same change that adds the consumer.

#### S7. Mobile vs web storage parallel pipeline

- **Leverage:** real cross-platform seam (4-5 callers per platform), but the current duplication is small and the platform-specific runtimes (browser File API + image-compression vs Expo ImagePicker + native upload) are genuinely different implementations that share only path strings and MIME constants.
- **Skip rule:** Pareto. Phase 4 (test surface expansion) prioritizes auth, RLS guards, redirect validation, server-action wrappers, and RPC envelope shape. Storage is not in P0/P1. Extracting `STORAGE_PATHS` constants saves a few lines but does not move the test-surface needle this sprint.
- **Reopen if:** path-scheme or MIME-allowlist drift causes a real bug, or before adding a third storage feature (file uploads, document upload), at which point extract `packages/config/storage.ts` first.

#### N1. `lib/admin/server-actions.ts` (one fire-and-forget audit helper)

- **Leverage:** 1 caller (`use-admin-users.ts` mutations).
- **Skip rule:** plan rule "abortar candidato si leverage <3". Moving the file to `lib/logging/admin.ts` is pure file relocation; ADR-0077 already locked the policy ("audit log placement: server action, not RPC"), so the current location matches the policy.
- **Reopen if:** a second server action needs the same audit-emission pattern.

#### N2. `audit/types.ts` is constants-only (rename to `audit/constants.ts`)

- **Leverage:** cosmetic.
- **Skip rule:** baseline itself flagged "leave-alone or rename". Renaming forces a barrel-or-grep update across web with zero behavior change. Anti-fragmentation rule applies.
- **Reopen if:** a real `types.ts` is added next to it (then disambiguate names) or a new fork conventionalizes file naming differently.

#### N3. `marketing/site-config.ts` mixes nav + footer + proxy allowlist

- **Leverage:** the proxy reads `MARKETING_PUBLIC_PREFIXES`, the footer reads `MARKETING_LEGAL_LINKS`, etc. Coupling exists but the file already documents "keep this file free of cookie/server imports", which is the actual guard against the bad-coupling failure mode.
- **Skip rule:** small benefit (split into `routes.ts` proxy-safe + `site-config.ts` UI-only) but two callers and the warning comment is sufficient. Splitting also forces caller updates with no test-surface gain.
- **Reopen if:** the proxy needs to read a non-route value from `site-config.ts` (real coupling violation), or a third audience appears.

#### N4. `lib/notifications/index.ts` (one fire-and-forget RPC wrapper)

- **Leverage:** 1 direct caller; baseline noted "the pattern recurs" but no second caller exists yet.
- **Skip rule:** plan rule "abortar candidato si leverage <3". The proposed `safeServiceRpc(name, args)` helper is exactly the kind of premature port (one adapter) the two-adapters rule prohibits.
- **Reopen if:** a second `lib/{domain}/index.ts` fire-and-forget RPC wrapper lands; at that point introduce `safeServiceRpc` and migrate both callers in the same change.

## Consequences

- **Phase 4 unblocked.** All P0/P1 modules in the test-coverage baseline (`docs/qa/baselines/2026-05-03-test-coverage.md`) are now stable enough to write interface-level tests against. The `lib/auth/` files that Phase 4 §4B targets are stable (they were declared "leave-alone" or "already deep"); only `redirect-by-role.ts` is a P1 gap to write a test for.
- **Mobile parity.** S2 closed the highest-impact mobile blocker (`useAdminUsers` + `AdminUser` exported from `@blueprint/hooks`).
- **No new standards needed.** Phase 2 anti-fragmentation policy held; no new `*.md` standards were created in Phase 3.
- **Future fork hygiene.** Forks inherit a slightly leaner `apps/web/lib/hooks/` (queries moved out, mutations stay) and a single `useRealtimeChannel` instead of four near-clones. Skipped items remain in the codebase exactly as they were on 2026-05-03; they are not "broken" by being skipped.

## Verification done before accepting this ADR

- `pnpm lint`: 0 errors.
- `pnpm exec tsc --noEmit -p apps/web/tsconfig.json`: 0 errors.
- `pnpm exec tsc --noEmit -p packages/hooks/tsconfig.json`: 0 errors.
- `pnpm exec tsc --noEmit -p apps/mobile/tsconfig.json`: 0 errors (the 2 documented mobile errors from app-snapshot.md:194 are resolved by S2).
- `pnpm test`: green across all 4 affected suites.

## Cross-references

- Plan: `~/.claude/plans/planea-como-mejoramos-para-luminous-walrus.md` Phase 3 (lines 186-237) and §3A `0-candidates exit` clause.
- Baseline: `docs/qa/baselines/2026-05-03-architecture-baseline.md` (the 13-candidate list).
- Coverage gap: `docs/qa/baselines/2026-05-03-test-coverage.md` (Phase 4 input).
- Related ADRs: 0072 (anon grants), 0073 (loop skill depth), 0077 (audit log placement).
