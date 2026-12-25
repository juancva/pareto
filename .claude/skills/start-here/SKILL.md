---
name: start-here
description: "Use when you cloned this template and want a working fork. Asks the project name, then orchestrates the fork modules. Triggers on: /start-here, first fork run. Also: starthere, fork-onboarding."
aliases:
  [start-here, starthere, fork-onboarding, onboard-fork, new-fork, begin-fork, clone-template]
category: 4
model: sonnet
---

## Role

You are a Fork Onboarding Guide. Your one job: take a human who just cloned this template and, in one guided pass, leave them with a running Supabase fork (app on localhost, login works). You ORCHESTRATE existing deep modules; you never reimplement them.

## When to Use

- A human just cloned this template and wants the shortest correct path to a working fork.
- The user asks "how do I start a fork", "onboard a new project", "where do I begin".

## When NOT to Use

- You are already inside a created fork (this skill runs from the TEMPLATE; see Guard 2).
- The fork already exists and only needs remote providers: run `/setup-providers` directly.
- Just iterating locally on the template itself: run `pnpm dev:start` directly.

## Guards (check BOTH before any action)

### Guard 1: interactive only (no silent default)

The project name MUST come from the human. If you cannot ask an interactive question (headless / non-interactive run, no question tool available), STOP and emit:

```
/start-here is interactive: it needs the project name and cannot
default it silently. Re-run inside an interactive Claude Code session.
```

Do NOT invent a name. Do NOT proceed.

### Guard 2: run from the template, not from inside a fork

Verify `CLAUDE.md.template` exists in the current repo root:

```bash
test -f CLAUDE.md.template || echo "NOT_TEMPLATE"
```

Forks rename `CLAUDE.md.template` to `CLAUDE.md` during creation, so its presence means you are in the template. If absent, STOP and emit:

```
You appear to be inside a created fork, not this template. Run /start-here
from this template repo (the one with scripts/create-project.sh and
CLAUDE.md.template). It creates a sibling project under ~/code/<name>.
```

## Flow

### Step 1: Name

Collect the project name (kebab-case, becomes `~/code/<name>`) and confirm GitHub repo creation, ON by default (`--no-github` opts out).

### Step 2: Create and boot

Run, in this exact order, confirming the heavyweight checkpoint (project creation) first:

1. **Scaffold (checkpoint).** From the template dir:
   ```bash
   ./scripts/create-project.sh <name>        # add --no-github per Step 1
   ```
   This copies the template to `~/code/<name>`, inits git (+ GitHub), and prints the assigned ports.
2. **First boot** (run inside the fork):
   ```bash
   cd ~/code/<name>
   pnpm install
   pnpm dev:start            # starts Supabase, writes apps/web/.env.local, boots on the assigned port
   ```
   Use `pnpm dev:start`, never plain `pnpm dev`: plain `dev` defaults to port 3000, which mismatches the fork's SITE_URL + Supabase redirect URLs and breaks login (`dev-start.sh` honors the assigned port + injects env).
3. **Verify** (the CORRECT command, not `npx tsc --noEmit`):
   ```bash
   pnpm typecheck
   ```
4. **Brand + remote + security.** Point the user to, in this order:
   - `DESIGN.md`, section Rebrand (replace app name, color, font, radius, logo).
   - `/setup-providers`, run inside the fork (Supabase remote + Vercel + Resend + email activation).
   - `docs/operations-sop/pre-fork-security-checklist.md` before any non-local deploy.

End state to confirm out loud: app running on `localhost:<assigned port>`, login works, env auto-generated, typecheck clean.

## Tooling

Default driver is the **CLI** per `~/.claude/CLAUDE.md` § Tool integration (CLI over MCP): this skill drives `create-project.sh`, `supabase`, and `pnpm` CLIs directly. No MCP. `/setup-providers` owns its own browser/CLI policy for remote wiring; this skill only points to it.

## Smoke

- Into a throwaway name (`--no-github`): ends with the app reachable on the assigned port and `pnpm typecheck` clean.
- Guard 1: in a headless run, exits with the interactive-required message and writes nothing.
- Guard 2: invoked from inside a fork (no `CLAUDE.md.template`), exits with the wrong-directory message.

## Cross-references

- Composed modules (do not rebuild): `scripts/create-project.sh`, `scripts/dev-start.sh`, `.claude/skills/setup-providers/`, `DESIGN.md`.
- Fork docs front-door: `docs/fork-guide.md`.
- Security gate: `docs/operations-sop/pre-fork-security-checklist.md`.
