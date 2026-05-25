# /setup-providers dry-run validation on fresh fork clone

**Date:** 2026-05-24
**Phase:** 5, task 7 (E2E walkthrough) of plan `ya-enchanted-bird`
**Scope:** Validate that the orchestrator's pre-mutation surface (prereqs, idempotency scan, state init, secret refusal) works end to end on a fresh fork clone.
**Out of scope:** Live provider mutations. Sub-skill runtime confirmation (3 VERIFY flags) lands when sub-skill builders run, not in this PR.

## Setup

```bash
git clone ~/code/pareto /tmp/pareto-fork-test
cd /tmp/pareto-fork-test
git checkout dev   # already on dev
```

`pnpm install` was skipped: dry-run validation does not touch `node_modules`. The orchestrator scripts are pure bash.

## Validation steps and outcomes

### 1. Prerequisites

```bash
bash .claude/skills/setup-providers/scripts/prereqs.sh
```

Output:

```
[OK] All prerequisites met (supabase, vercel, jq, curl).
```

Pass. All four CLIs resolved on the test machine.

### 2. Idempotency scan

```bash
bash .claude/skills/setup-providers/scripts/smoke.sh check_existing_config
```

Output: `none`. Pass. Fresh fork has no pre-existing `NEXT_PUBLIC_SUPABASE_URL` (non-local), no `.vercel/`, no `RESEND_API_KEY`. The orchestrator would proceed without asking re-configure / skip / abort.

### 3. State init

```bash
bash .claude/skills/setup-providers/scripts/state.sh init
```

Output:

```
[OK] Initialized /private/tmp/pareto-fork-test/.pareto/setup-state.json
```

State file content matches the SKILL.md schema (version 1, 3 providers all `pending`, `started_at` ISO 8601). Pass.

### 4. Gitignore coverage

```bash
git check-ignore .pareto/setup-state.json
```

Output: `.pareto/setup-state.json`. Pass: the `.pareto/` entry in `.gitignore` covers the state file.

### 5. Secret refusal regex

Attempted to write a fake JWT into the state file:

```bash
bash .claude/skills/setup-providers/scripts/state.sh write \
  '.providers.supabase.url' \
  '"eyJhbGciOiJIUzI1NiJ9_fake_jwt_token_aaaa"'
```

Output:

```
[REFUSED] state.sh refuses to write secrets. Use apps/web/.env.local instead.
  key_path: .providers.supabase.url
  hint:     state file is metadata-only. Store keys/tokens/passwords in .env.local.
```

Pass. Exit code 1, write rejected, hint surfaced. The metadata-only invariant holds.

## Finding (should-fix, doc drift)

`SKILL.md` "Step 3: Initialize state" calls the command `scripts/state.sh state_init`, but the script's subcommand is `init`, not `state_init`. The script rejects `state_init` with `[ERROR] unknown command: state_init`.

Fix options:
- Update SKILL.md to call `scripts/state.sh init` (cheaper, matches the script's existing CLI shape `{init|read|write|path}`).
- Or rename the script's subcommand to `state_init` (more verbose but matches the doc).

Recommend the SKILL.md edit. Severity: should-fix (orchestrator would error out on Step 3 if executed literally from the doc). Not blocking this PR; the script works correctly when invoked with `init`. File a follow-up in app-snapshot App Health or fix in the next /setup-providers PR.

## Validation depth disclosure

Per the plan's Phase 5 task 7 wording: full runtime validation (real Supabase remote link, Vercel `env add`, Resend domain verification) lands when the 3 surviving VERIFY flags resolve. Those flags belong to sub-skill builders, not this PR. The dry-run path validated here is the scaffold-level acceptance criterion.

## What was NOT checked

- `/setup-providers --dry-run` invoked from a Claude Code session inside the fork (the slash command lives in `.claude/skills/`; this audit ran the scripts directly because the validation was performed from a different working directory).
- Sub-skill dispatch flow (no sub-skill exists with executable logic yet; Phase 1 was scaffold).
- `pnpm dev:start` boot smoke (out of scope for dry-run validation; depends on real provider config).
- macOS-only validation; not exercised on Linux/CI.

## Cross-references

- Plan: `~/.claude/plans/ya-enchanted-bird.md`
- Skill: `.claude/skills/setup-providers/SKILL.md`
- DAC doc: `docs/integrations/setup-providers.md`
- ADRs: `docs/decisions/0107-setup-providers-v1-scope.md`, `docs/decisions/0105-browser-engine-policy.md`
