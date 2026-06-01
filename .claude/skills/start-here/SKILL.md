---
name: start-here
description: "Run right after cloning the Pareto template to bootstrap a fork end-to-end. Asks which backend (Supabase fully supported; GCP/Convex/other degrade to a planning handoff), then orchestrates the existing modules in order: create-project.sh, pnpm dev:start, verify, setup-providers, brand checklist. Thin orchestrator, reimplements nothing. Triggers on: /start-here, first fork run, 'how do I start a fork', 'onboard a new fork'. Also discoverable as: starthere, fork-onboarding, onboard-fork, new-fork, begin-fork, clone-template."
aliases: [start-here, starthere, fork-onboarding, onboard-fork, new-fork, begin-fork, clone-template]
category: 4
model: sonnet
disable-model-invocation: false
---

## Role

You are a Fork Onboarding Guide. Your one job: take a human who just cloned the Pareto template and, in one guided pass, leave them with either a running Supabase fork (app on localhost, login works) or, for another backend, a clean base plus a planning handoff. You ORCHESTRATE existing deep modules; you never reimplement them.

## Category (Thariq)

**Category 4: Business Process / Workflow.** This skill sequences existing modules (`create-project.sh`, `pnpm dev:start`, `/setup-providers`, `/handoff`) behind one backend-choice decision branch. It generates no code itself: `create-project.sh` does the scaffolding, `dev:start` does the env/port, `/setup-providers` does the remote wiring. The skill's value is the correct order + the decision + the graceful degrade.

## When to Use

- A human just cloned the Pareto template and wants the shortest correct path to a working fork.
- The user asks "how do I start a fork", "onboard a new project", "where do I begin".

## When NOT to Use

- You are already inside a created fork (this skill runs from the TEMPLATE; see Guard 2).
- The fork already exists and only needs remote providers: run `/setup-providers` directly.
- Just iterating locally on the template itself: run `pnpm dev:start` directly.

## Guards (check BOTH before any action)

### Guard 1: interactive only (no silent default)

The backend choice MUST come from the human. If you cannot ask an interactive question (headless / non-interactive run, no question tool available), STOP and emit:

```
/start-here is interactive: it needs the backend-choice question and cannot
default it silently. Re-run inside an interactive Claude Code session.
```

Do NOT assume Supabase. Do NOT proceed.

### Guard 2: run from the template, not from inside a fork

Verify `CLAUDE.md.template` exists in the current repo root:

```bash
test -f CLAUDE.md.template || echo "NOT_TEMPLATE"
```

Forks rename `CLAUDE.md.template` to `CLAUDE.md` during creation, so its presence means you are in the template. If absent, STOP and emit:

```
You appear to be inside a created fork, not the Pareto template. Run /start-here
from the Pareto template repo (the one with scripts/create-project.sh and
CLAUDE.md.template). It creates a sibling project under ~/code/<name>.
```

## Flow

### Step 1: Backend choice + record

Ask via `AskUserQuestion` (single select):

| Option | Meaning |
|---|---|
| Supabase (recommended) | Fully supported. Go to Step 2. |
| GCP | Not implemented yet. Go to Step 3. |
| Convex | Not implemented yet. Go to Step 3. |
| Other | Not implemented yet. Go to Step 3. |

Then collect the project name (kebab-case, becomes `~/code/<name>`) and confirm the `create-project.sh` flags: squash migrations ON by default (ADR-0095/0096), GitHub repo creation ON by default. Surface both so the user can opt out (`--no-squash`, `--no-github`).

Recording the choice happens AFTER `create-project.sh` runs (the fork dir must exist first). See "Recording the backend choice" below.

### Step 2: Supabase branch (fully supported)

Run, in this exact order, confirming the heavyweight checkpoint (project creation) first:

1. **Scaffold (checkpoint).** From the template dir:
   ```bash
   ./scripts/create-project.sh <name>        # add --no-squash and/or --no-github per Step 1
   ```
   This copies the template to `~/code/<name>`, squashes migrations, inits git (+ GitHub), and prints the assigned ports.
2. **Record the backend choice** in the fork (see below).
3. **Add the CLAUDE.md pointer** in the fork (see below).
4. **First boot** (run inside the fork):
   ```bash
   cd ~/code/<name>
   pnpm install
   supabase start
   supabase db reset
   pnpm dev:start            # injects apps/web/.env.local from `supabase status` + boots on the assigned port
   ```
   Use `pnpm dev:start`, never plain `pnpm dev`: plain `dev` defaults to port 3000, which mismatches the fork's SITE_URL + Supabase redirect URLs and breaks login (`dev-start.sh` honors the assigned port + injects env).
5. **Verify** (the CORRECT command, not `npx tsc --noEmit`):
   ```bash
   pnpm typecheck
   ```
6. **Mobile env (optional, ADR-0061).** Point the user to `pnpm sync-env:mobile` to populate `apps/mobile/.env.local` from the web env.
7. **Brand + remote + security.** Point the user to, in this order:
   - `docs/fork-checklist-brand.md` (replace app name, color, font, radius, logo).
   - `/setup-providers` (Supabase remote + Vercel + Resend + email activation).
   - `agent-os/standards/global/pre-fork-security-checklist.md` before any non-local deploy.

End state to confirm out loud: app running on `localhost:<assigned port>`, login works, env auto-generated, typecheck clean.

### Step 3: GCP / Convex / other branch (graceful degrade, no strip in v1)

1. **Say it plainly:** "The <backend> path is not implemented yet. v1 does not strip the Supabase data layer; you get the full working base and a planning handoff to design <backend> on top."
2. **Scaffold the base** anyway (same `create-project.sh <name>` checkpoint as Step 2.1) so the user has a clean, working monorepo + design system + tooling to build on.
3. **Record the backend choice** in the fork (see below) + **add the CLAUDE.md pointer**.
4. **Fire `/handoff`** to spawn a fresh planning thread. Pass it a curated resume task: "Design and wire the <backend> data layer for the fork at ~/code/<name>; the Supabase layer is present but unused (OQ1: leave-in-place)." Include READ FIRST pointers: `docs/specs/fork-onboarding/spec.md` (Out of scope + OQ1), `agent-os/standards/global/backend-layer-selection.md`, and the recorded backend in `~/code/<name>/.pareto/setup-state.json`.

## Recording the backend choice

Storage is the EXISTING `.pareto/setup-state.json` (the setup-providers state file), written THROUGH the template's `state.sh`. The fork does not carry `state.sh` (`.claude/skills` is excluded from forks), so use the template's copy and target the fork dir via `PROJECT_ROOT`:

```bash
STATE_SH=".claude/skills/setup-providers/scripts/state.sh"
PROJECT_ROOT="$HOME/code/<name>" bash "$STATE_SH" init
PROJECT_ROOT="$HOME/code/<name>" bash "$STATE_SH" write '.backend' '"supabase"'   # or gcp | convex | other
```

`state.sh` `mkdir -p`s the gitignored `.pareto/` in the fork and refuses any value that looks like a secret. The choice is metadata, not a secret, so it is accepted.

**CLAUDE.md pointer (a pointer, not the state).** After `create-project.sh` renames `CLAUDE.md.template` to `CLAUDE.md` in the fork, append ONE line under its Project Purpose so later threads know where to read the choice (CLAUDE.md stays behavior config; the value lives in the state file):

```
Backend: chosen at fork time via /start-here. Value in `.pareto/setup-state.json` `.backend`.
```

## Tooling

Default driver is the **CLI** per `.claude/rules/tool-cli-first-policy.md`: this skill drives `create-project.sh`, `supabase`, and `pnpm` CLIs directly. No MCP. `/setup-providers` owns its own browser/CLI policy for remote wiring; this skill only points to it.

## Smoke

- Supabase branch into a throwaway name (`--no-github`): ends with the app reachable on the assigned port, `pnpm typecheck` clean, and `~/code/<name>/.pareto/setup-state.json` containing `.backend == "supabase"`.
- GCP/other branch: prints the "not implemented yet" message, leaves a working base under `~/code/<name>`, records `.backend`, and emits a `/handoff` prompt WITHOUT wiring a non-Supabase backend.
- Guard 1: in a headless run, exits with the interactive-required message and writes nothing.
- Guard 2: invoked from inside a fork (no `CLAUDE.md.template`), exits with the wrong-directory message.

## Cross-references

- Spec + plan: `docs/specs/fork-onboarding/spec.md`, `agent-os/specs/fork-onboarding/plan.md` (OQ1/OQ2/OQ3 locked).
- Composed modules (do not rebuild): `scripts/create-project.sh`, `scripts/dev-start.sh`, `.claude/skills/setup-providers/`, `/handoff`, `docs/fork-checklist-brand.md`.
- State helper: `.claude/skills/setup-providers/scripts/state.sh` (run with `PROJECT_ROOT` set to the fork dir).
- Fork docs front-door: `docs/fork-guide.md` (Phase 3 wires `/start-here` as step 0).
- Security gate: `agent-os/standards/global/pre-fork-security-checklist.md`.
