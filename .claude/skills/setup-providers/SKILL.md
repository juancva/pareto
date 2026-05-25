---
name: setup-providers
description: Use when post-fork wiring Supabase remote + Vercel + Resend so pnpm dev:start boots cleanly. Triggers on: /setup-providers, connect-providers, post-fork-setup. CLI-first orchestrator with .pareto/setup-state.json resume. Also discoverable as: setup, setuproviders, connectproviders, postforksetup, connect-providers, post-fork-setup.
aliases: [setup-providers, setuproviders, setup, connect-providers, connectproviders, post-fork-setup, postforksetup]
model: sonnet
category: 5
---

## Role

You are a Fork Setup Orchestrator. Guide the user through connecting Supabase (remote), Vercel, and Resend after cloning the Pareto template, so `pnpm dev:start` boots without manual env plumbing. CLI-first; browser only when the provider forces it.

## Category (Thariq)

**Category 5: Code Scaffolding & Templates.** This skill scaffolds project state (env vars, linked projects, verified domain) end-to-end. Not a one-shot generator; an interactive orchestrator with resume.

## Gotchas

See `references/gotchas.md` for the full set. Top 3:

1. **State file is metadata-only.** `.pareto/setup-state.json` NEVER contains secrets. Secrets go to `apps/web/.env.local`. `scripts/state.sh` refuses writes matching API key / JWT / password regex.
2. **Sub-skills may not exist yet.** This is Phase 1. If `/setup-supabase`, `/setup-vercel`, or `/setup-resend` are not yet implemented, detect and surface clearly: do not crash, do not fabricate steps.
3. **Idempotency is mandatory.** If `apps/web/.env.local` already has non-localhost `NEXT_PUBLIC_SUPABASE_URL`, or `.vercel/` exists, or `RESEND_API_KEY` is set: ASK before overwriting. Never silently clobber.

## When to Use

- Just cloned the Pareto template and need to wire it to real provider accounts before first `pnpm dev:start`
- Resuming a previously interrupted setup (`--resume` reads state file)
- Re-provisioning a specific provider after rotation (`--only=supabase|vercel|resend`)

## When NOT to Use

- Local-only iteration (no remote providers needed): just run `pnpm dev:start` directly
- All three providers already configured and working: nothing to do
- Upgrading an existing fork's framework versions: out of scope
- Production deploy / DNS / Stripe / mobile-only setup: out of scope (deferred to v2; see ADR-0106)

## Browser engine

Default: `agent-browser` (per `.claude/rules/browser-engine-policy.md` and ADR-0105).
Fallback to `claude --chrome` ONLY if one of the 4 signals fires: (a) captcha in flow, (b) 2FA visible code required, (c) extracting UI state that already depends on a logged-in human session, (d) provider blocks headless. Cite the signal at the call site.

## State file schema

Location: `.pareto/setup-state.json` (gitignored). Metadata only; no secrets.

```json
{
  "version": "1",
  "started_at": "ISO8601",
  "providers": {
    "supabase": { "status": "pending|ready|skipped|error|external", "project_ref": null, "url": null, "last_smoke_at": null },
    "vercel":   { "status": "pending|ready|skipped|error|external", "project_id": null, "preview_url": null, "last_smoke_at": null },
    "resend":   { "status": "pending|ready|skipped|error|pending_dns", "domain": null, "domain_verified_at": null, "last_smoke_at": null }
  }
}
```

Statuses:
- `pending`: not started
- `ready`: provider wired and smoke passed
- `skipped`: user explicitly skipped
- `error`: last attempt failed; user must intervene
- `external`: pre-existing config detected; user chose to keep
- `pending_dns` (Resend only): API key set, DNS records pending propagation

SECURITY: scripts/state.sh refuses any value matching `eyJ[A-Za-z0-9]{10,}`, `(sk|pk|rk)-[A-Za-z0-9]{10,}`, `_key`, `passw`, `.token`, `.secret`. If a write is refused, the orchestrator MUST surface the refusal to the user and abort, not silently swallow.

## Execution flow

### Step 1: Prerequisites

Run `scripts/prereqs.sh`. It checks `supabase`, `vercel`, `jq`, `curl`. If any is missing, it prints OS-specific install commands and exits 1. Do NOT proceed to any mutation until this passes.

Fresh clones on some OS configurations lose the executable bit. Run once defensively:

```bash
chmod +x .claude/skills/setup-providers/scripts/*.sh
```

### Step 2: Idempotency scan

Run `scripts/smoke.sh check_existing_config`. It returns one of:
- `supabase_external` if `NEXT_PUBLIC_SUPABASE_URL` is non-localhost
- `vercel_linked` if `.vercel/` exists
- `resend_configured` if `RESEND_API_KEY` is present in `.env.local`

For each detected, ASK via `AskUserQuestion`: re-configure (start fresh) / skip (mark `external`, leave alone) / abort.

### Step 3: Initialize state

Call `scripts/state.sh init`. Creates `.pareto/setup-state.json` if missing. If `--resume`, reads existing state and skips providers with `status: ready`.

### Step 4: Dispatch sub-skills (sequential)

For each provider in order `supabase → vercel → resend`:

1. Read state. If `status: ready` or `external` (and not `--force`), skip.
2. Dispatch the sub-skill with the `--as-substep` flag and write a context brief to `/tmp/setup-providers-context.md` (so the sub-skill knows it is orchestrated, not standalone).
3. If the sub-skill does not exist yet (Phase 1 of build), surface: `Sub-skill /setup-{provider} not yet implemented. Plan reference: ya-enchanted-bird.md Phase {N}.` Continue to next provider; mark current as `pending`.
4. After sub-skill returns, parse its exit status and update state via `scripts/state.sh`.
5. Run the provider-specific smoke check (sub-skill defines it).

Sequential is mandatory: Vercel needs Supabase env vars before it can deploy; Resend needs Vercel for DNS (if Vercel manages domain).

### Step 5: Final summary

Print a 3-row table: provider, status, next action (if any). Surface unresolved items (e.g., `resend: pending_dns: re-run with --only=resend after DNS propagation`). Cite the state file path so the user can inspect.

## Flags

| Flag | Effect |
|---|---|
| `--dry-run` | List 3 providers with status `pending`, show steps that WOULD run, write nothing |
| `--resume` | Skip providers already at `status: ready` in the state file |
| `--only=supabase\|vercel\|resend` | Run a single provider; skip the others |
| `--force` | Overwrite existing config without prompting (DANGEROUS; use only when re-provisioning) |

## Smoke

After full run:
- `.pareto/setup-state.json` exists with all 3 providers at `status: ready` (or `pending_dns` for Resend if DNS still propagating)
- `apps/web/.env.local` has: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- `pnpm dev:start` boots without "Missing env var" warnings
- Sign-up form on `http://localhost:3000/sign-up` creates a row in remote Supabase auth.users AND triggers a Resend email to the test address

Dry-run smoke: `/setup-providers --dry-run` prints 3 providers with status `pending`, lists planned steps, does NOT touch `.env.local`, `.vercel/`, or `.pareto/`.

## Cross-references

- Plan: `~/.claude/plans/ya-enchanted-bird.md`
- Browser policy: `.claude/rules/browser-engine-policy.md` + `docs/decisions/0105-browser-engine-policy.md`
- v1 scope decision: `docs/decisions/0107-setup-providers-v1-scope.md` (Phase 4.5 of plan)
- Sub-skills (to be built in Phases 2-4): `.claude/skills/setup-supabase/`, `.claude/skills/setup-vercel/`, `.claude/skills/setup-resend/`
- Reused skill: `.claude/skills/resend-setup/` (DNS records via `vercel dns add`)
- Env injection pattern: `scripts/dev-start.sh:369-423`
- Gotchas detail: `references/gotchas.md`
