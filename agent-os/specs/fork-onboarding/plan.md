# Plan: Fork Onboarding + Backend Checkpoint

Spec: `docs/specs/fork-onboarding/spec.md`
Gap evidence: `docs/qa/2026-05-31-fork-test-supabase-gaps.md`
Quality bar: Staff-grade Pareto 80/20. No backend adapter/seam, no Convex/GCP logic, no elaborate wizard.

## execution_strategy

```yaml
execution_strategy:
  base_branch: dev
  branch_naming: "feat/phase-{id}-{slug}"
  worktree_path_template: "trees/phase-{id}/"
  parallelism_max: 1   # phases are sequential (P2 depends on P1, P3 validates both)
  port_base: 3000
  merge_target: dev
  release_target: main
  worktreeinclude: ".worktreeinclude"
```

Las fases son secuenciales (no paralelas): la Fase 2 (el entry point) depende de que la Fase 1
deje el camino Supabase correcto y scriptable, y la Fase 3 valida todo de punta a punta. Por eso
`parallelism_max: 1`. No hay keywords de riesgo (auth/payments/RLS/migration/webhook/billing) en el
sentido de modificar esa lógica: tocamos scripts de fork, config de pnpm, docs y un skill nuevo.
El trabajo entra a una sola rama `feat/fork-onboarding` desde `dev`.

## Plan-time decisions (resolved with rationale; user may override at execute time)

- **OQ1 (non-Supabase path): leave-in-place + warn + handoff.** v1 does NOT strip the Supabase
  data layer. It warns "backend X not implemented", leaves the working base, and opens a `/handoff`
  planning thread. Stripping is a bigger, reversible-later effort. Cheapest correct option.
- **OQ2 (new skill vs extend setup-providers): NEW thin orchestrator skill.** It runs at fork
  CREATION time and composes the existing deep modules (`create-project.sh` + the corrected
  post-clone steps + `/setup-providers` for remote). `/setup-providers` stays focused on remote
  provider wiring inside an already-created fork. Separation keeps both modules deep.
- **OQ3 (name): `/start-here` (working).** NOT `/clone-pareto` (the word "pareto" should not ride
  into forks). Final name confirmable at execute time. `fork-checklist-brand.md` reference updated
  to match.

### plan-critic corrections applied (2026-05-31)

- **No new env-gen script.** `scripts/dev-start.sh:378-433` ALREADY injects `.env.local` from
  `supabase status -o env`, idempotently, and `:460` already boots on the assigned `PORT`. A new
  `gen-fork-env.sh` would duplicate it (two SSoTs for the exact key-mapping Gap 3 calls fragile).
  Decision: **make `pnpm dev:start` the canonical first-run** (it already solves env + port); the
  `/start-here` skill calls `dev:start`, not a new helper.
- **R3 re-scoped** from "new script" to "fix the `.env.example` key/comment lie + verify dev-start
  injects the intended key" (a 2-line config/doc fix). That is the only part of Gap 3 `dev-start.sh`
  does NOT already cover.
- **Backend choice (R7)** recorded as a field in the EXISTING `.pareto/setup-state.json` (add
  `"backend": "supabase|gcp|convex|other"`), not a new file and not a CLAUDE.md line.
- **Mobile env (ADR-0061)** added: the Supabase path must point to `pnpm sync-env:mobile`.
- **Squash path** (default ON, riskiest, ADR-0095/0096) gets an isolated smoke in Phase 3.

---

## Phase 1: Correct + scriptable Supabase fork path

Goal: make the documented Supabase fork path correct on first try, and extract the reusable
building blocks (env generation, right port, right verify) the entry point will compose.
Reversibility: all cheap (script/config/doc). Lands first.

files_owned:
- `scripts/create-project.sh`
- `scripts/dev-start.sh` (verify/adjust injection only; do NOT add a new env-gen script)
- `pnpm-workspace.yaml` and/or `.npmrc`
- `apps/web/.env.example`
- `docs/fork-guide.md`, `FORK-GUIDE.md`
- `docs/qa/2026-05-31-fork-test-supabase-gaps.md`

phase_metadata:
  smoke_checkpoint: "re-run a local fork (./scripts/create-project.sh ft-smoke --no-github --no-squash) then in the fork: pnpm install && supabase start && supabase db reset && pnpm typecheck && pnpm lint && pnpm build && boot on assigned port + curl /login == 200; then clean up"
  review_tier: medium

Tasks:
1. **Commit the Gap 1 fix + gap report.** `scripts/create-project.sh` port-scan `|| true` guard
   (already applied) + `docs/qa/2026-05-31-fork-test-supabase-gaps.md`. One commit.
   standards: [review-foundations-axis]
   NEW (fix already written)
2. **R2 — pnpm build-scripts allowlist.** Add `onlyBuiltDependencies` (sharp, esbuild, msw,
   @posthog/cli, core-js, protobufjs, unrs-resolver) to `pnpm-workspace.yaml` (or `.npmrc`) so
   forks build without `pnpm approve-builds`. Verify with a production `pnpm build` in the smoke fork.
   standards: [review-foundations-axis, global/dev-principles]
   reuse candidate: existing pnpm config (check pnpm-workspace.yaml first)
3. **R5 — dev-port correctness.** Make `pnpm dev:start` the canonical documented first-run: it
   already honors the fork-assigned port (`dev-start.sh:460`, `PORT=${DEV_PORT}`) AND injects env.
   Demote/warn plain `pnpm dev` (defaults to 3000, mismatches SITE_URL + Supabase redirect URLs →
   broken login). Do NOT pin `next dev -p` per-fork (a second port-source that drifts from
   `config.toml`). Auth redirects must work on first boot. (Sequence: this lands BEFORE Task 4.)
   standards: [review-foundations-axis, frontend/design-first-workflow]
   reuse: dev-start.sh (already correct; just make it canonical)
4. **R3 — fix the env key lie (NOT a new script).** `dev-start.sh:378-433` already generates
   `.env.local` from `supabase status -o env`. The only uncovered part of Gap 3 is the
   `.env.example` comment lie: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-anon-key` (var says
   publishable, comment says anon) while `supabase status` now prints both `ANON_KEY` and
   `PUBLISHABLE_KEY`. Fix the comment/value in `.env.example` and verify `dev-start.sh` injects the
   intended key. Add a pointer to `pnpm sync-env:mobile` (ADR-0061) for mobile env.
   standards: [review-foundations-axis, global/dev-principles]
   NEW (2-line config/doc fix; no new module)
5. **R4 — fix verification docs.** Replace `npx tsc --noEmit` with `pnpm typecheck` in
   `docs/fork-guide.md` Post-Setup Verification; audit `FORK-GUIDE.md` for other false-green
   commands; align the documented first-run to `pnpm dev:start` (per Task 3).
   standards: [review-foundations-axis, documentation portability]
   NEW

## Phase 2: Guided entry point skill (`/start-here`)

Goal: a single thin orchestrator skill run at fork-creation time. Composes Phase 1's corrected
pieces; does not reimplement them.
Depends on: Phase 1 (env gen, port, verify must exist + be correct first).

files_owned:
- `.claude/skills/start-here/**` (new skill)
- `docs/fork-checklist-brand.md` (update the `/clone-pareto` forward-reference)

phase_metadata:
  smoke_checkpoint: "/artifact-scorer on the new skill (floor 90+); dry-run the Supabase branch end-to-end into a throwaway fork; dry-run the GCP branch and confirm it warns + emits a /handoff prompt without wiring Supabase"
  review_tier: medium

Tasks:
1. **Backend choice + record (R7).** AskUserQuestion: Supabase / GCP / Convex / other. Persist the
   choice as a `"backend"` field inside the EXISTING `.pareto/setup-state.json` (the setup-providers
   state file), NOT a new file and NOT a CLAUDE.md line (CLAUDE.md is behavior config, not state).
   standards: [review-foundations-axis, artifact-quality (skill floor 90+)]
   reuse: .pareto/setup-state.json + scripts/state.sh (extend, do not parallel)
2. **Supabase branch (fully supported).** Orchestrate in order: run `create-project.sh` (checkpoint),
   then `pnpm dev:start` (which injects env per R3 + boots on the correct port per R5), run the
   CORRECT verify (R4), point to `pnpm sync-env:mobile` (mobile env, ADR-0061), then to
   `fork-checklist-brand.md` + `/setup-providers`. End state: app running on localhost, login works.
   standards: [review-foundations-axis, global/feature-development-workflow]
   reuse: create-project.sh, dev-start.sh, /setup-providers, fork-checklist-brand.md (compose, do not rebuild)
3. **GCP/Convex/other branch (graceful degrade, OQ1).** State "not implemented yet", leave the
   working base in place (no strip in v1), and fire `/handoff` to a fresh planning thread to design
   that backend with the human + AI. Curated handoff prompt (READ FIRST pointers + the backend choice).
   standards: [review-foundations-axis, artifact-quality]
   reuse: /handoff skill (compose)
4. **Skill polish + Ecosystem Companion Check.** Description with aliases, MEMORY.md pointer,
   cross-refs to fork-guide. Run `/artifact-scorer --adversarial` (Tier 1 floor 90+).
   standards: [review-foundations-axis, artifact-quality]
   NEW

## Phase 3: Docs wiring + end-to-end validation

Goal: make the entry point the documented "start here", and prove the success criterion live.
Depends on: Phases 1-2.

files_owned:
- `docs/fork-guide.md`, `FORK-GUIDE.md`, `README.md`
- `docs/decisions/` (one new ADR)

phase_metadata:
  smoke_checkpoint: "full live fork via /start-here (Supabase branch, DEFAULT squash ON) into a throwaway dir: app boots on correct port + login 200 within target time; then GCP branch produces warn + handoff; clean up both"
  review_tier: light

Tasks:
1. **Docs front-door.** Update `docs/fork-guide.md` + `FORK-GUIDE.md` + `README.md` so `/start-here`
   is step 0; the manual steps become the fallback ("Manual Fork").
   standards: [review-foundations-axis, documentation portability]
2. **ADR: backend checkpoint + non-Supabase degrade policy.** Record OQ1/OQ2 decisions so future
   threads do not re-debate (why we chose scaffold-time choice + warn/handoff over a runtime adapter).
   standards: [review-foundations-axis]
   reuse: /record-decision
3. **Live end-to-end validation incl. SQUASH path + close gap report.** Re-run the fork through
   `/start-here` with squash ON (default; untested so far, ADR-0095/0096 dump gotchas): confirm
   migrations apply and app boots. Confirm all 5 gaps closed. Mark the gap report resolved.
   standards: [review-foundations-axis, verification-before-claims]
   NOTE: this closes the "squash untested" coverage gap the report flagged.

## Out of scope (carried from spec)

No Convex/GCP backend logic, no runtime multi-backend adapter/seam, no elaborate wizard, no
duplication of `create-project.sh` / `/setup-providers`. Migration squash + GitHub creation + remote
wiring are existing flows the entry point points to, not rebuilt here.
