# Spec: Fork Onboarding + Backend Checkpoint

Date: 2026-05-31
Source: grill-me session + /research (2026 best practices) + live fork test gap report
  (`docs/qa/2026-05-31-fork-test-supabase-gaps.md`).
Quality bar: Staff-grade Pareto (80/20). No enterprise, no runtime backend abstraction.

## Problem (walked back from the request)

A first-time forker has no single "start here". The template already has the pieces
(`create-project.sh`, `/setup-providers`, fork docs, brand checklist) but the human must
orchestrate them mentally, and three undocumented details silently break things a beginner
cannot diagnose (env key choice, false-green verify command, dev port mismatch breaking auth
redirects). Separately, the template assumes Supabase, but the user wants forkers to be able to
choose another backend (GCP/Convex), be told honestly it is not implemented, still get a clean
base, and be handed off to a planning thread to build it.

## Agreed design (the shape)

A single guided entry point (working name `/start-here`, run right after clone) that does 3 things:

1. **Ask the backend** (AskUserQuestion): Supabase / GCP / Convex / other.
2. **Supabase path (fully supported):** orchestrate what already exists in the right order:
   run/checkpoint the fork, generate `apps/web/.env.local` deterministically from
   `supabase status`, run the CORRECT verification (typecheck/lint/boot on the CORRECT port),
   point to brand checklist + `/setup-providers` for remote. End state: app running on localhost
   with working login.
3. **GCP / Convex / other path (graceful degrade):** state clearly "not implemented yet", leave
   the backend-agnostic shell (monorepo + design system + UI + tooling, minus the Supabase data
   layer is NOT stripped automatically in v1 — see open question), and fire `/handoff` to a fresh
   planning thread to design that backend with the human + AI.

This bundles the fixes for the gaps below, since the guided path IS the fix for 3/4/5.

## Requirements (each traces to a gap or the design)

- R1 [done] Fork script must not abort when a sibling `~/code/` project has an odd Supabase
  config. (Gap 1 — fixed in `scripts/create-project.sh`; keep in plan for commit + a guard test.)
- R2 Ship a `pnpm` build-scripts allowlist (`onlyBuiltDependencies` in `pnpm-workspace.yaml`
  or `.npmrc`) so `sharp`/`esbuild` build on fork without `pnpm approve-builds`. Verify a
  production `pnpm build`. (Gap 2)
- R3 Deterministic env generation: a step/helper that reads `supabase status -o env` and writes
  `apps/web/.env.local` with the right keys, removing the anon-vs-publishable guess. (Gap 3)
- R4 Fix fork-guide verification: replace `npx tsc --noEmit` with `pnpm typecheck`. Audit the
  doc for other false-green commands. (Gap 4)
- R5 Resolve the dev-port mismatch: make `pnpm dev` honor the assigned port OR make `pnpm dev:start`
  the canonical documented first run OR pin `-p <port>` in the web dev script at fork time. Pick
  one; today docs and scripts disagree. Auth redirects must work on first boot. (Gap 5)
- R6 The entry point orchestrates existing artifacts (`create-project.sh`, `/setup-providers`,
  `fork-checklist-brand.md`); it does NOT reimplement them.
- R7 Backend choice is recorded (so later threads/AI know what was chosen and what is unsupported).

## Success criteria (observable)

A human who has never seen the repo clones it, runs ONE command, and within a few minutes either:
- (Supabase) has the app running on localhost with working login, env auto-generated, verified; OR
- (GCP/Convex/other) gets a clear "not supported yet" + a clean base + a handoff prompt opened in
  a separate planning thread.

## Out of scope (explicit, to prevent churn)

- No Convex or GCP backend logic. No runtime/multi-backend adapter or seam. (Research consensus:
  choose at scaffold time, do not abstract; Supabase and Convex cannot be abstracted cheaply.)
- No elaborate multi-step wizard (research anti-pattern). A short guided flow + checklist only.
- No new fork tooling that duplicates `create-project.sh` / `/setup-providers`.
- Migration squash, GitHub creation, and remote provider wiring are existing flows, not rebuilt
  here (the entry point points to them).

## Open questions for planning

- OQ1: For the non-Supabase path, does v1 actually STRIP the Supabase data layer, or just leave it
  in place + warn + handoff (cheaper, reversible)? Recommendation: leave-in-place + warn + handoff
  in v1; stripping is a bigger, separate effort.
- OQ2: Entry point as a new skill vs extending `/setup-providers` with a backend-choice front door.
- OQ3: Final name (`/start-here` vs `/clone-pareto` referenced in fork-checklist-brand.md).
