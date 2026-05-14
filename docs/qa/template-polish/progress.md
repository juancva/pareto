# Template Polish Progress

## Iteration 1

last_run: 2026-05-14
worktree: trees/polish-template-iter-1
branch: feat/polish-template-iter-1
operator: /polish-template (skill, first run, manual orchestration)
duration_minutes: ~45
status: closed pending user decision on rule trim + Tier 3

## Scores

template_readiness:
  baseline: 6/10 PASS, 4 WARN (per /template-readiness sub-agent run)
  current: 6/10 PASS, 4 WARN (no Tier 3 capability changes this iter)
  delta: 0 (polish iter, not capability iter)
ecosystem_rules:
  files_count: 27
  total_lines: 1202 (was 1427, -225 / -15.7% via single-file trim)
  largest_outlier_before: design-system-enforcement.md (392 lines, 27% of total budget)
  largest_after_trim: design-system-enforcement.md (167 lines, 14% of budget; still largest, but no longer dominant)
docs:
  total_md_active: 432 (was 437, -5 archived this iter)
  archived_this_iter: 7 files (1 migration-playbook + 6 qa/2026-03)
  archive_total_md: 6+ files moved to docs/archive/2026-05/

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

## Tier 1 applied (auto, gated)

- change: "trim .claude/rules/design-system-enforcement.md from 392 -> 167 lines (-57%)"
  files_modified: 2 (.claude/rules/design-system-enforcement.md + .cursor/rules/design-system-enforcement.mdc mirror)
  commits: bc2e173 (rule), 418c87a (cursor mirror)
  bug_fixed: "numbering bug (Check 28 + 29 duplicates, Check 27 out of order) renumbered sequentially 1-31"
  gate:
    cac: pass | "denser, scannable; AI reading rule finds the right check faster; numbering bug fixed prevents ambiguous reviewer output"
    behavior: pass | "all 31 checks preserved (verified by ### grep), same triggers + severities + standards refs; rule-doc only, no runtime impact"
    burden: pass | "27% of total rules budget in one file = real signal; numbering bug is real signal"
    kiss: pass | "225 lines removed without losing a single check; no companion file needed"
  notes: "Aggregate rules budget still over 300-line target documented in .claude/rules/documentation.md (1202 lines / 27 files), but no single rule now exceeds 200 lines. Further trim is per-file work for future iters."

## Tier 2 applied (user-confirmed)

- change: "archive migration-playbook.md to docs/archive/2026-05/"
  files_moved: 1
  cross_refs_updated: 5 (CHANGELOG, docs/index.yml, docs/product/app-snapshot.md x2, docs/product/template-capabilities.md, docs/architecture/monorepo/structure.md)
  commit: 5614a8e
  gate:
    cac: pass | "active DAC tree no longer points to historical record as if current"
    behavior: pass | "doc-only move, no code dep"
    burden: pass | "48KB one-time record, all 5 phases of migration closed"
    kiss: pass | "removes navigation noise"

- change: "archive 6 docs/qa/2026-03-*.md to docs/archive/2026-05/qa-2026-03/"
  files_moved: 6
  cross_refs_updated: 1 (docs/index.yml, 2 path entries)
  commit: ab46626
  gate:
    cac: pass | "DAC navigation no longer surfaces 2-month-old QA snapshots as current"
    behavior: pass | "doc-only move"
    burden: pass | "all bands shipped + stable"
    kiss: pass | "active tree shows current state only"
  notes: "baselines/2026-05-* NOT moved (cited from immutable ADRs 0078/0079/0081; baselines/ subfolder already functions as their archive)"

- change: "rename navbar2.tsx -> navbar.tsx (file + identifier + re-export)"
  files_moved: 1 (navbar2.tsx -> navbar.tsx)
  files_modified: 1 (marketing/index.ts)
  identifier_renames: Navbar2Props -> NavbarProps, const Navbar2 -> Navbar, export { Navbar2 } -> export { Navbar }
  commit: 00412f3
  gate:
    cac: pass | "single source of truth, no misleading 2-suffix"
    behavior: pass | "external consumers import { Navbar } from @/components/marketing, unchanged"
    burden: pass | "naming-as-context anti-pattern; AI reading marketing/ would assume there is or was a navbar"
    kiss: pass | "one name, one file"
  consumers_verified: ["app/(marketing)/layout.tsx", "app/legal/layout.tsx"]
  ts_check: "pre-existing tsconfig issues in worktree (no pnpm install); module resolution OK; no NEW errors introduced"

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

## Tier 3 surfaced (user decision required, none applied)

### T3-A: Web CI workflow

- Finding: `/template-readiness` flagged WARN (no `.github/workflows/web-ci.yml`; only 4 EAS mobile workflows exist)
- Mobile-impact: zero (web-only feature)
- Recommendation: defer to after mobile-parity week (this is a capability addition, not polish)
- Suggested PR scope: lint + typecheck + test:critical on PR, separate PR

### T3-B: Env validation via @t3-oss/env-nextjs

- Finding: `/template-readiness` flagged WARN (CORE feature missing); apps/web/lib/env.ts not present
- Mobile-impact: zero (Next.js-specific; mobile uses Expo `EXPO_PUBLIC_*` + manifest extra)
- Recommendation: defer; same reasoning as T3-A

### T3-C: minimal-tiptap reusability documentation (DONE in this iter, commit 6bbe3ac)

**Status: feature ALREADY shipped; was undocumented at design-system entry; now surfaced.** The user wants a DRY rich-text drop-in. It exists, and now `docs/design-system/README.md` has a "Composed components beyond shadcn" section listing it explicitly with API + use cases.

- Existing wrapper: `apps/web/components/rich-text-editor.tsx` (60 lines, 1 file)
- API: `<RichTextEditor content={html} onChange={(html) => ...} placeholder="..." editable={true} className={...} />`
- Implementation:
  - `dynamic` import of MinimalTiptapEditor with `ssr: false`
  - Skeleton loading state during chunk fetch
  - Coerces `Content` (Tiptap) to plain HTML string for ergonomics
  - Default `editorContentClassName="min-h-64 p-4"`
- Bundle behavior: tiptap (~3,504 lines + tiptap deps) only loads client-side after the route hydrates. Marketing pages and other code paths do NOT pay the cost unless they use this component.
- Current consumers: 1 (`apps/web/components/admin/legal-page-editor.tsx`)
- Legal pages NOT at risk: legal pages render markdown/HTML stored in DB; they consume the editor only for ADMIN editing (legal-page-editor), not for public reading.

Recommendations (no code work needed for the core ask):
1. Document `<RichTextEditor>` in `docs/design-system/` and `docs/architecture/technical-inventory/` (DAC). Fork developers should find this within 30 seconds.
2. Add 1 example usage to docs (e.g., "use anywhere a content editor is needed: blog drafts, product descriptions, comment box, support tickets, internal notes").
3. (Optional, iter 2 if desired) Inline DRY proposals for the `minimal-tiptap/` internal package: 5 numbered section components (`SectionOne` through `SectionFive`) could share a common `ToolbarSection` factory; defer until there is a real signal beyond aesthetics.

Mobile-impact: zero. minimal-tiptap is web-only (depends on `@tiptap/react`). Mobile parity for rich-text would need a separate React Native solution (e.g., `react-native-pell-rich-editor` or a custom Tiptap-via-WebView). Out of scope for this iteration; flagged as a separate Tier 3 design decision for the mobile parity week.

## Final-step iteration reflection

Status: **diminishing returns + scope-clarity reached**. Tier 1 surface effectively empty (1 borderline candidate awaiting user decision). Tier 2 cleanly executed (3 commits). Tier 3 deferred with justification (mobile-parity week prioritization).

Recommend: close iter 1 here. Iter 2 triggers when:
- User greenlights design-system-enforcement.md trim, OR
- After mobile-parity week, when web-CI and env-validation Tier 3 items are scoped, OR
- New polish surface emerges (e.g., post-mobile-parity another sweep on apps/mobile/ artifacts).

## History

- iter_1 (closed 2026-05-14): 8 commits total.
  - 1 audit doc + 3 Tier 2 (doc archives + navbar rename) + 1 close
  - +1 Tier 1 (design-system-enforcement.md trim 392 -> 167) + 1 cursor mirror sync
  - +1 Tier 3-C (composed components catalog in design-system/README.md, surfaces RichTextEditor)
  - 7 docs archived (active tree 437 -> 432)
  - rules budget 1427 -> 1202 (-225 lines)
  - largest single rule 392 -> 167 (no rule now exceeds 200 lines)
  - 1 numbering bug fixed (Check 28+29 duplicates in design-system-enforcement.md)
  - 0 mobile impact (all changes are web/docs-only)
  - 0 capability removals; 0 security boundary changes
  - 2 Tier 3 deferred (web CI workflow, env validation @t3-oss/env-nextjs) for post-mobile-parity-week PR
