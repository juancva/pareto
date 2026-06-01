# Fork Test (Supabase path) — Gap Report

Date: 2026-05-31
Tester: live end-to-end fork of the template into `~/code/pareto-forktest`
Command: `./scripts/create-project.sh pareto-forktest --no-github --no-squash`
Goal: answer "does a fork produce a running app?" before designing fork onboarding.

## Verdict

**YES, a fork produces a running app.** Landing (`/`) and `/login` both serve HTTP 200,
the app renders (107 KB landing), `pnpm typecheck` is clean (4/4), `pnpm lint` has 0 errors
(2 warnings). Migrations (57) + seed + storage buckets all apply via `supabase db reset`.

But the documented happy path has 5 friction points a first-time forker will hit. None block
"it runs"; several silently break things a beginner cannot diagnose (auth redirects, false
green checks).

## Gaps found (ordered by consequence)

### Gap 1 — fork script aborts on a sibling project with an unusual Supabase config [FIXED]
- **Symptom:** `create-project.sh` exits 1 at Step 2.5 (port assignment) with no error message.
- **Root cause:** `set -euo pipefail` + the port-scan line. A sibling project under `~/code/`
  (`medprosshare`) has no `[api]` section, so the extraction pipe exits 1 and kills the script.
- **Consequence:** any forker with another Supabase project of a different shape in `~/code/`
  cannot fork. Hard failure, opaque.
- **Fix applied:** appended `|| true` to the PORT_VAL extraction in `scripts/create-project.sh`.
- **Status:** fixed in template, re-ran fork successfully.

### Gap 2 — pnpm v10 ignores build scripts (sharp, esbuild, msw, posthog) [VERIFY]
- **Symptom:** `pnpm install` warns: "Ignored build scripts: @posthog/cli, core-js, esbuild,
  msw, protobufjs, sharp, unrs-resolver. Run pnpm approve-builds...".
- **Consequence (potential):** `sharp` (image optimization) and `esbuild` not building could
  bite at `pnpm build` / image rendering time. Dev (Turbopack) booted fine, so dev is unaffected.
- **Recommendation:** ship a `pnpm-workspace.yaml` `onlyBuiltDependencies` allowlist (or
  `.npmrc`) so forks do not have to discover `pnpm approve-builds`. Verify a production `pnpm build`.

### Gap 3 — env key ambiguity: which key goes in PUBLISHABLE_KEY? [DOC/DX]
- **Symptom:** `.env.example` says `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-anon-key`, but
  `supabase status` now prints TWO keys: `ANON_KEY` (legacy JWT) and `PUBLISHABLE_KEY`
  (`sb_publishable_...`). The var name says "publishable"; the comment says "anon-key".
- **Consequence:** a beginner does not know which to paste. Picking wrong may or may not work
  depending on the new/legacy key model.
- **Recommendation:** an onboarding step (or a small `gen-env` helper) that reads
  `supabase status -o env` and writes `apps/web/.env.local` deterministically. Removes the guess.

### Gap 4 — documented verification command `npx tsc --noEmit` checks nothing [DOC]
- **Symptom:** `fork-guide.md` Post-Setup Verification says run `npx tsc --noEmit`. At repo root
  there is NO `tsconfig.json`, so tsc prints its help text and exits 0 — green, but nothing checked.
- **Consequence:** false confidence. The real command is `pnpm typecheck` (turbo, per-package).
- **Recommendation:** fix the doc to `pnpm typecheck`. (Same for any `tsc` references.)

### Gap 5 — `pnpm dev` ignores the assigned port; breaks auth redirects [HIGH for beginners]
- **Symptom:** fork assigned port 3002 and set `NEXT_PUBLIC_SITE_URL=localhost:3002` +
  Supabase `config.toml` redirect URLs to 3002. But `pnpm dev` runs plain `next dev`, which
  defaults to 3000, finds it busy, and falls to 3001. App ran on 3001.
- **Consequence:** the app runs on a port that mismatches its own SITE_URL and Supabase auth
  redirect allow-list. Login/redirect flows break. A beginner cannot diagnose this.
- **Note:** only `pnpm dev:start` (dev-start.sh) honors the assigned DEV_PORT. But the
  verification doc tells forkers to run `pnpm dev`.
- **Recommendation:** make `@pareto/web`'s `dev` script honor the assigned port (e.g. read a
  committed `DEV_PORT`), OR change the docs to use `pnpm dev:start` as the canonical first run,
  OR have the fork script pin `-p <port>` in the web dev script. Pick one; today they disagree.

## NOT tested in this pass (coverage gaps to close separately)

- **Migration squash (Step 3, default ON).** Ran with `--no-squash` to avoid stopping the
  template's running Supabase (parallel worktree active). Squash is the riskiest fork step
  (see MEMORY "Supabase DB Dump Gotchas", ADR-0095/0096). Needs its own isolated test.
- **GitHub repo creation (Step 5).** Ran `--no-github` (outward-facing, irreversible).
- **`pnpm build` (production).** Only dev boot tested; Gap 2 (sharp/esbuild) needs a build run.
- **`/setup-providers`** remote wiring (Supabase remote + Vercel + Resend). Local only here.
- **Brand customization** (`fork-checklist-brand.md`). Title still reads "Pareto" (expected).

## How this drives the onboarding design

The 5 gaps cluster into exactly what a single entry point should absorb:
- Gaps 3, 4, 5 are "the human had to know an undocumented detail" → a guided first-run that
  generates env, runs the RIGHT checks, and starts on the RIGHT port removes all three.
- Gap 1 is robustness (fixed).
- Gap 2 is a one-line config commit.

The "shell + handoff for GCP/Convex" branch is unaffected by these (it never wires Supabase),
which reinforces splitting the entry point: Supabase path = guided + verified; other backends =
shell + `/handoff` to a planning thread.
