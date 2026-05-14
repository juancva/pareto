# Template Polish Progress

## Iteration 1

last_run: 2026-05-14
worktree: trees/polish-template-iter-1
branch: feat/polish-template-iter-1
operator: /polish-template (skill, first run, manual orchestration)
duration_minutes: in-progress

## Scores

template_readiness:
  baseline: 6/10 PASS, 4 WARN (per /template-readiness sub-agent run)
  current: same (audit-only this phase)
  delta: 0
ecosystem_rules:
  files_count: 27
  total_lines: 1427
  largest_outlier: design-system-enforcement.md (392 lines, 27% of total budget in one file)
docs_count:
  total_md: 437
  one_time_records_in_active_tree: 16+ (migration-playbook.md + docs/qa/baselines/* + dated docs/qa/*)

## Audit findings vs plan expectations

The plan listed 4 dead-weight items expected as easy Tier 1 wins. Reality:

- `dogfood-output/`: ABSENT (already removed in prior work)
- root `plan-status.yml`: ABSENT (already removed in prior work)
- `trees/` empty subdirs: ABSENT (only the active worktree present)
- `CLAUDE.md.template`: PRESENT and **NOT dead weight**. Referenced by `scripts/create-project.sh` lines 94-96 (renamed to `CLAUDE.md` on fork bootstrap) and `.templateignore` line 19. **HARD SKIP.**

Outcome: 0 of 4 anticipated Tier 1 dead-weight commits remain. The real Tier 1 surface this iteration is much smaller than the plan anticipated. Captured below as a learning.

## Tier 1 (auto-applicable, gated)

Only one genuine candidate this iteration:

- **Trim `.claude/rules/design-system-enforcement.md` (392 lines) via `/artifact-scorer`**
  - source: manual scan + plan reference
  - evidence: 392 lines = 27% of total rules budget in one file. Other 26 rules average <40 lines.
  - proposed action: run `/artifact-scorer` on the file, apply scorer-driven trims (NOT a rewrite), re-score until 90+
  - estimated commit msg: `refactor(rules): trim design-system-enforcement to <N> lines per scorer`
  - confidence: medium (depends on scorer findings; deferred to user decision since this is the only Tier 1 item)
  - status: PENDING USER GREENLIGHT (single Tier 1 item; not auto-applying without confirmation)

## Tier 2 (confirm with user)

- **Archive `docs/architecture/monorepo/migration-playbook.md` (48KB) to `docs/archive/2026-05/`**
  - rationale: one-time record of a completed migration; still in active docs tree
  - trade-offs: forks bootstrapping after the migration won't surface this in DAC navigation, but the record stays in repo for git history + archive folder
  - source: plan + manual size check

- **Archive 14 baselines in `docs/qa/baselines/2026-05-03-*` and `2026-05-05-*` to `docs/archive/2026-05/baselines/`**
  - rationale: closed-iteration evidence (architecture overhaul Phase 5+6 closed, per MEMORY); ~280KB
  - trade-offs: links from old ADRs / memory entries break; need cross-ref sweep
  - source: manual scan

- **Archive older `docs/qa/*.md` dated 2026-03-15 to 2026-03-30 (~7 files)**
  - rationale: closed-iteration evidence, much older than current active QA docs
  - trade-offs: same as above
  - source: manual scan

- **Rename `apps/web/components/marketing/navbar2.tsx` -> `navbar.tsx`**
  - rationale: file IS the active marketing navbar (re-exported as `Navbar` from `marketing/index.ts:11`); the "2" suffix misleads (suggests dead variant). Per Code-as-Context: a fresh AI reading this would assume `navbar2` is a temp/legacy file.
  - trade-offs: touches `index.ts` re-export and any direct imports (probably minimal); single small commit
  - source: plan + manual import scan

## Tier 3 (design decisions for user)

- **Add web CI workflow** (`.github/workflows/web-ci.yml`)
  - finding: `/template-readiness` flagged WARN; only mobile EAS workflows present
  - options: (a) lint+typecheck+test:critical on PR, (b) plus build verification, (c) leave to forks
  - source: template-readiness audit

- **Add env validation via `@t3-oss/env-nextjs`** (`apps/web/lib/env.ts`)
  - finding: `/template-readiness` flagged WARN; standard CORE feature missing
  - options: add as Tier 1 capability vs leave for forks
  - source: template-readiness audit

- **`minimal-tiptap` internal DRY**: NOT investigated this iteration (Tier 3 fixed = stays). No proposal.

## Hard skip / out of scope (correctly avoided)

- `CLAUDE.md.template` (active fork-bootstrap asset; plan was wrong)
- `supabase/migrations/*` (historical, never touched)
- `lib/auth/*`, `apps/web/lib/supabase/proxy.ts`, `middleware.ts` (auth/security boundary)
- `apps/web/components/ui/*` (shadcn primitives, pre-built code protected)
- `apps/web/components/ui/minimal-tiptap/*` (Tier 3 fixed)
- Stripe / payments (not present in template, no surface)
- RLS policies (in migrations, never touched)

## Recommended Tier 1 commit sequence (this iteration)

1. `chore(template-polish): add iter 1 audit progress.md` (THIS commit, audit deliverable)
2. (only if user approves) `refactor(rules): trim design-system-enforcement per scorer`

That is the entire Tier 1 surface for iter 1. Tier 2 has 4 candidates pending user decision.

## Fundamentals violations caught

- None auto-applied. Single Tier 1 candidate (rule trim) deferred for user greenlight given small queue.

## Tier 1 applied (auto)

- (none yet; awaiting user decision on the single candidate)

## Learnings (iter 1, no action proposals yet per plan)

- type: false_positive (plan-vs-reality)
  description: "Plan listed 4 dead-weight items expected as Tier 1 wins. 3 of 4 already removed in prior work; 1 (CLAUDE.md.template) is actively used by scripts/create-project.sh. Audit must always confirm against current repo state, never trust pre-written task lists."
  proposal: null (iter 1 captures only)

- type: scope_gap
  description: "Tier 1 surface this iter shrunk to 1 item. Most polish work in this template now lives at Tier 2 (doc archive) and Tier 3 (web CI, env validation). Skill should consider whether Tier 1 will ever be the bulk of work in mature templates, or if mature templates always converge to Tier 2/3-heavy iterations."
  proposal: null (iter 1 captures only)

- type: false_negative
  description: "Audit caught navbar2.tsx via plan reference, not via dead-weight scanner (it's not dead, it's misnamed). Pure dead-weight scanners do not catch naming-as-context issues. Phase A may need a 'naming hygiene' sub-step from iter 2 onwards."
  proposal: null (iter 1 captures only)

## History

- iter_1: audit phase complete, 0 dead weight remaining (already cleaned), 1 Tier 1 candidate pending, 4 Tier 2 + 2 Tier 3 surfaced for user decision.
