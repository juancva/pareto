# Worktree Rescue Inventory: 2026-05-23

> Forensic snapshot of worktrees with unmerged commits found in Pareto repo on 2026-05-23.
> Reference incident: 2026-05-19 parallel-subagent session.
> Recovery plan: `~/.claude/plans/ticklish-dazzling-naur.md`

## Summary

| Metric | Value |
|--------|-------|
| Total worktrees scanned | 13 |
| With commits ahead of `dev` | 13 |
| Unique tickets affected | 12 (DEBT-016 duplicated) |
| Total orphan commits | 27 |
| Open PRs | 1 (#37 pattern-audit) |
| Stash entries | 1 (`pre-cleanup-merge`) |
| Untracked migrations in worktrees | 1 (pattern-audit) |
| Base `dev` SHA at scan | `2d78a8f6ebb37b035295bd1cb746cea30940b890` |

## Triage classification

| Tier | Count | Action |
|------|-------|--------|
| P0-SECURITY | 2 | Merge first (PR #37 + PKO-279) |
| P1-TEST | 3 | Merge after P0 |
| P1-DUPLICATE | 1 | Abandon (dedupe DEBT-016) |
| P2-CLEANUP | 5 | Merge in batch |
| P3-REFACTOR | 2 | Merge last (potential conflicts with slices 4-5) |

## Per-worktree dossier


### P1-DUPLICATE - DEBT-016 (duplicate of a618)

- **Worktree path:** `.claude/worktrees/agent-a0257aec74eb1a0e8`
- **Branch:** `worktree-agent-a0257aec74eb1a0e8`
- **HEAD commit:** `3d53bb93`
- **Subject:** test: extend test:critical deploy gate to include critical packages (DEBT-016)
- **Author / Date:** juancva / 2026-05-19 13:55:14 -0500
- **Commits ahead of dev:** 1
- **Files changed vs dev:** 4 ( 4 files changed, 9 insertions(+), 3 deletions(-))
- **Action:** abandon
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - packages/hooks/package.json
  - packages/utils/package.json
  - packages/validators/package.json


### P0-SECURITY - PKO-279 protect_profile_fields search_path

- **Worktree path:** `.claude/worktrees/agent-a308d6759be1193fa`
- **Branch:** `worktree-agent-a308d6759be1193fa`
- **HEAD commit:** `2f3cf704`
- **Subject:** fix(security): harden protect_profile_fields search_path to '' + FQN refs (PKO-279)
- **Author / Date:** juancva / 2026-05-19 15:01:02 -0500
- **Commits ahead of dev:** 1
- **Files changed vs dev:** 3 ( 3 files changed, 113 insertions(+), 1 deletion(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - docs/product/app-snapshot.md
  - supabase/migrations/20260519195650_harden_protect_profile_fields_searchpath.sql


### P2-CLEANUP - PKO-278 mobile auth error.tsx + uncommitted docs

- **Worktree path:** `.claude/worktrees/agent-a3e95614804454f87`
- **Branch:** `worktree-agent-a3e95614804454f87`
- **HEAD commit:** `4b38a09d`
- **Subject:** chore(mobile): delete unused (auth)/error.tsx placeholder (PKO-278)
- **Author / Date:** juancva / 2026-05-19 13:48:03 -0500
- **Commits ahead of dev:** 1
- **Files changed vs dev:** 1 ( 1 file changed, 49 deletions(-))
- **Action:** review-uncommitted
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
 M CHANGELOG.md
 M docs/product/app-snapshot.md
```
- **Files touched (top 15):**
  - apps/mobile/src/app/(auth)/error.tsx


### P2-CLEANUP - DEBT-013 compress-image native

- **Worktree path:** `.claude/worktrees/agent-a52a9a13c6aac1d56`
- **Branch:** `feat/cleanup-compress-image-native`
- **HEAD commit:** `b449c4b1`
- **Subject:** docs: update CHANGELOG and remove DEBT-013 from app-snapshot (cleanup wave 2026-05-19)
- **Author / Date:** juancva / 2026-05-19 15:08:46 -0500
- **Commits ahead of dev:** 2
- **Files changed vs dev:** 5 ( 5 files changed, 140 insertions(+), 16 deletions(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - apps/mobile/package.json
  - docs/product/app-snapshot.md
  - packages/storage/package.json
  - packages/storage/src/_internal/compress-image.native.ts


### P2-CLEANUP - DEBT-014 avatar.native upload parity

- **Worktree path:** `.claude/worktrees/agent-a58c551b33989dc41`
- **Branch:** `worktree-agent-a58c551b33989dc41`
- **HEAD commit:** `06c1cafe`
- **Subject:** docs: mark DEBT-014 resolved in CHANGELOG + app-snapshot + storage index
- **Author / Date:** juancva / 2026-05-19 15:12:34 -0500
- **Commits ahead of dev:** 3
- **Files changed vs dev:** 8 ( 8 files changed, 183 insertions(+), 88 deletions(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - apps/mobile/package.json
  - apps/mobile/src/app/(app)/account.tsx
  - apps/mobile/src/lib/storage/avatar.native.ts
  - docs/product/app-snapshot.md
  - packages/storage/src/avatar.native.ts
  - packages/storage/src/index.ts
  - pnpm-lock.yaml


### P1-TEST - DEBT-016 test:critical expansion (preferred)

- **Worktree path:** `.claude/worktrees/agent-a618f4614c62d3b87`
- **Branch:** `worktree-agent-a618f4614c62d3b87`
- **HEAD commit:** `a1e39f84`
- **Subject:** docs: record test:critical expansion in CHANGELOG (DEBT-016 resolved)
- **Author / Date:** juancva / 2026-05-19 14:48:41 -0500
- **Commits ahead of dev:** 2
- **Files changed vs dev:** 5 ( 5 files changed, 23 insertions(+), 3 deletions(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - packages/hooks/package.json
  - packages/utils/package.json
  - packages/validators/package.json
  - turbo.json


### P1-TEST - BUG-004 RLS multi-user smoke

- **Worktree path:** `.claude/worktrees/agent-a71ebdef44b6424aa`
- **Branch:** `worktree-agent-a71ebdef44b6424aa`
- **HEAD commit:** `f93dd22d`
- **Subject:** test(rls): add real multi-user RLS smoke (integration, gated by SUPABASE_INTEGRATION) (BUG-004)
- **Author / Date:** juancva / 2026-05-19 18:26:44 -0500
- **Commits ahead of dev:** 1
- **Files changed vs dev:** 4 ( 4 files changed, 396 insertions(+), 4 deletions(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - apps/web/package.json
  - apps/web/tests/integration/rls/multi-user-rls.integration.test.ts
  - docs/qa/2026-05-19-rls-real-smoke.md


### P3-REFACTOR - Phase 3A AdminAuditLogTable split

- **Worktree path:** `.claude/worktrees/agent-a81944730c951ac78`
- **Branch:** `worktree-agent-a81944730c951ac78`
- **HEAD commit:** `c1acbcb6`
- **Subject:** refactor(arch): Phase 3A split AdminAuditLogTable into AuditLogFilters + AuditLogDetailSheet
- **Author / Date:** juancva / 2026-05-19 10:48:34 -0500
- **Commits ahead of dev:** 1
- **Files changed vs dev:** 3 ( 3 files changed, 351 insertions(+), 262 deletions(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - apps/web/components/admin/admin-audit-log-table.tsx
  - apps/web/components/admin/audit-log/detail-sheet.tsx
  - apps/web/components/admin/audit-log/filters.tsx


### P2-CLEANUP - ADR-0093 Zod sanitization

- **Worktree path:** `.claude/worktrees/agent-aac5a546c7a6a73f8`
- **Branch:** `feat/cleanup-handleerror-zod-gap`
- **HEAD commit:** `6a23183c`
- **Subject:** docs(adr): amend ADR-0093 with Zod sanitization (2026-05-19)
- **Author / Date:** juancva / 2026-05-19 15:02:02 -0500
- **Commits ahead of dev:** 2
- **Files changed vs dev:** 9 ( 9 files changed, 196 insertions(+), 13 deletions(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - docs/decisions/0093-handle-error-allowlist-defense-in-depth.md
  - docs/product/app-snapshot.md
  - packages/db/__tests__/errors-zod-sanitization.test.ts
  - packages/db/package.json
  - packages/db/src/errors.ts
  - packages/db/tsconfig.json
  - packages/db/vitest.config.ts
  - pnpm-lock.yaml


### P1-TEST - BUG-003 ai-chat route handler tests

- **Worktree path:** `.claude/worktrees/agent-aafed7c31ee3f5c89`
- **Branch:** `worktree-agent-aafed7c31ee3f5c89`
- **HEAD commit:** `917b4071`
- **Subject:** docs(changelog): record ai-chat unit test coverage (BUG-003)
- **Author / Date:** juancva / 2026-05-19 18:24:48 -0500
- **Commits ahead of dev:** 2
- **Files changed vs dev:** 2 ( 2 files changed, 431 insertions(+))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - apps/web/tests/unit/api/ai-chat.test.ts


### P2-CLEANUP - BUG-002 admin tabs horizontal scroll

- **Worktree path:** `.claude/worktrees/agent-ab468b23d9c9c72d3`
- **Branch:** `feat/cleanup-admin-tabs-scroll`
- **HEAD commit:** `f293eaad`
- **Subject:** docs: update CHANGELOG and remove BUG-002 from app health (BUG-002 resolved)
- **Author / Date:** juancva / 2026-05-19 13:49:24 -0500
- **Commits ahead of dev:** 2
- **Files changed vs dev:** 3 ( 3 files changed, 34 insertions(+), 19 deletions(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - CHANGELOG.md
  - apps/web/components/admin/admin-settings-tabs.tsx
  - docs/product/app-snapshot.md


### P3-REFACTOR - Phase 1C useHorizontalOverflow move

- **Worktree path:** `.claude/worktrees/agent-aef600c045b2abc16`
- **Branch:** `worktree-agent-aef600c045b2abc16`
- **HEAD commit:** `2e77fd25`
- **Subject:** refactor(arch): Phase 1C move useHorizontalOverflow to apps/web (DOM-only hook out of cross-platform package)
- **Author / Date:** juancva / 2026-05-19 10:31:05 -0500
- **Commits ahead of dev:** 1
- **Files changed vs dev:** 4 ( 4 files changed, 5 insertions(+), 3 deletions(-))
- **Action:** merge
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
(clean)
```
- **Files touched (top 15):**
  - apps/web/components/ui/table.tsx
  - apps/web/hooks/use-horizontal-overflow.ts
  - apps/web/tests/unit/hooks/use-horizontal-overflow.test.ts
  - packages/hooks/src/index.ts


### P0-SECURITY - Pattern audit (PR #37 OPEN) + 1 untracked migration

- **Worktree path:** `trees/pattern-audit-2026-05-19`
- **Branch:** `feat/pattern-audit-2026-05-19`
- **HEAD commit:** `bd5a1e3f`
- **Subject:** refactor(audit): move audit emit to server-side for 3 admin lifecycle RPCs
- **Author / Date:** juancva / 2026-05-19 12:40:09 -0500
- **Commits ahead of dev:** 1156
- **Files changed vs dev:** 799 ( 799 files changed, 28394 insertions(+), 18162 deletions(-))
- **Action:** merge-pr-37
- **Conflict pre-check:** none detected
- **Uncommitted in worktree:**
```
?? supabase/migrations/20260519182431_audit_emit_admin_update_profile_direct_insert.sql
```
- **Files touched (top 15):**
  - .claude/rules/backend-layer-selection.md
  - .claude/rules/blueprint-readme-sync.md
  - .claude/rules/cross-platform-parity.md
  - .claude/rules/design-system-enforcement.md
  - .claude/rules/entity-hook-ssot.md
  - .claude/rules/expo-env-prefix.md
  - .claude/rules/mobile-auth-pattern.md
  - .claude/rules/monorepo-import-guard.md
  - .claude/rules/no-cookies-in-cache-scope.md
  - .claude/rules/platform-file-pair.md
  - .claude/rules/post-migration-doc-sync.md
  - .claude/rules/proxy-public-files.md
  - .claude/rules/supabase-project.md
  - .claude/rules/technical-inventory-sync.md
  - .claude/skills/capture-capability/SKILL.md


## Stash entry

- **Stash:** `stash@{0}`
- **Subject:** On dev: pre-cleanup-merge: baseline comment edit + untracked migrations from pattern-audit
- **Action:** apply or drop after pattern-audit (PR #37) is merged
- **Files:**
  - supabase/migrations/20260519015130_squashed_baseline.sql

## Notes for resolver

1. **DEBT-016 dedupe:** keep `agent-a618...` (2 commits, includes docs), abandon `agent-a025...` (code only, no docs). Diff between them: docs commit `a1e39f84` not in `a025...`.
2. **Untracked migration in trees/pattern-audit-2026-05-19:** `supabase/migrations/20260519182431_audit_emit_admin_update_profile_direct_insert.sql`. Read before deciding: include in PR #37 or abandon.
3. **`agent-a3e9...` uncommitted:** CHANGELOG.md + app-snapshot.md have edits not in any commit. Doc-sync interrupted. Commit before opening PR.
4. **PR #37 drift:** 4 days vs current `dev` (slices 1-8 merged after). High-probability conflicts in technical-inventory + CHANGELOG. Resolve via rebase before merge.
5. **Removal blocked:** none of these worktrees should be `git worktree remove`-d until their commits are confirmed in `origin/dev`.

## Status tracking

Update this section as merges complete:

| Item | Status | PR | Notes |
|------|--------|----|-------|
| PKO-279 search_path | deferred | - | Migration timestamp 19-may conflicts with squash baseline 20260519195650. Needs rename to post-23-may + slice2 overlap review. |
| Pattern audit | DRAFT | #50 | 14 of 20 commits cherry-picked clean (`feat/pattern-audit-clean`). Excluded: Phase 1A/1B/3B (mobile UI conflicts with slice 1), fc126d08 (already in dev). Migration timestamp + slice2 grants overlap blocks merge until manual review. PR #37 CLOSED. |
| DEBT-016 test:critical | deferred | - | CHANGELOG conflict (slice docs entries overlap). |
| BUG-004 RLS smoke | deferred | - | `multi-user-rls.integration.test.ts` add/add conflict (slice2 created similar file). |
| BUG-003 ai-chat tests | deferred | - | `ai-chat.test.ts` add/add conflict (slice7 created similar file). |
| DEBT-013 compress-image | deferred | - | `compress-image.native.ts` content conflict (slice4 implemented different version). |
| DEBT-014 avatar native | deferred | - | `packages/storage/src/index.ts` + pnpm-lock conflicts (slice4 storage refactor overlap). |
| BUG-002 tabs scroll | deferred | - | `app-snapshot.md` conflict (slice5 docs overlap). |
| ADR-0093 Zod | deferred | - | `packages/db/src/errors.ts` content conflict (slice2/8 modified error mapper). |
| PKO-278 mobile error.tsx | deferred | - | `app-snapshot.md` conflict (slice5 docs overlap). Worktree had uncommitted doc sync — committed as a12edbcc but not merged. |
| Phase 3A audit table split | deferred | - | `apps/web/components/admin/audit-log/filters.tsx` add/add conflict (slice5 created similar file). |
| Phase 1C horizontal overflow | **MERGED LOCAL** | - | Clean merge (no conflicts). HEAD: 2392cb4c. Awaiting push authorization. |
| DEBT-016 duplicate (abandon) | deferred | - | Same as DEBT-016. Will be cleaned up when DEBT-016 resolves. |
| Stash baseline | deferred | - | Still in `git stash list`. Untouched. Re-evaluate after #50 resolves. |

## Critical finding (root cause of conflicts)

The slices 1-8 review-loop merged to `dev` BETWEEN 2026-05-22 and 2026-05-23 covered the SAME ground as the orphan worktrees from 2026-05-19. Examples:
- Slice 1 auth hardening = covers same area as Phase 1A mobile auth + e81543d4 import fix
- Slice 2 db hardening = covers same area as PKO-279 search_path + REVOKE grants migration
- Slice 4 packages = covers same area as DEBT-013 (compress-image) + DEBT-014 (avatar)
- Slice 5 web-ui = covers same area as Phase 3A (audit-log filters) + BUG-002 (tabs scroll)
- Slice 7 mobile = covers same area as BUG-003 (ai-chat tests) + Phase 1A
- Slice 8 codification = covers same area as ADR-0093 amendment + docs/audit

The orphan work and the slices were independent attempts at the same problems. Until manual triage compares each conflict pair, we cannot say if the orphan version has unique value or is fully superseded.

**Recommendation:** treat the 9 conflicting worktrees as historical archive. Open a dedicated triage session with 30+ min per worktree to compare `worktree-version` vs `slice-version` and decide.
