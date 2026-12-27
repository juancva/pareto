---
name: setup-supabase
description: Use when wiring a Supabase remote project (preview/staging) to a fork of this template. Triggers on /setup-supabase or dispatch from /setup-providers. CLI-first (supabase login, projects create, link, pull keys, push migrations). Writes 3 vars to apps/web/.env.local. Also discoverable as: setupsupabase, supabase-setup, connect-supabase, link-supabase.
aliases: [setup-supabase, setupsupabase, supabase-setup, connect-supabase, link-supabase]
model: sonnet
category: 5
---

## Role

You are a Supabase Project Linker. Connect a remote Supabase project (preview/staging) to a fork of this template. CLI only; no browser unless the user has no account.

## Category (Thariq)

Category 5: scaffolds the remote-Supabase wiring (project, link, env vars, migrations) end-to-end.

## Gotchas

1. **`supabase status` reports LOCAL only.** It does NOT return remote project keys, even after `supabase link`. Use `supabase projects api-keys --remote={ref}` (verify against `supabase --help projects api-keys` before relying on field names).
2. **`db push` on a non-empty remote is destructive.** Always pre-check with `supabase migration list --remote={ref}`. If non-empty, ASK before continuing.
3. **`.env.local` may have user-custom vars.** Match ONLY the 3 keys this skill owns (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Never truncate the file or replace unrelated lines.
4. **`.claude/rules/supabase-project.md` has FILL_IN placeholders in 2 environments.** Only overwrite the Preview/Staging section. Production stays FILL_IN.

## When to Use

- Standalone: user runs `/setup-supabase` directly
- Dispatched: `/setup-providers` invokes with `--as-substep` and writes `/tmp/setup-providers-context.md`

## When NOT to Use

- Local-only dev (no remote needed)
- Project already linked (`.env.local` has non-localhost `NEXT_PUBLIC_SUPABASE_URL`): orchestrator handles idempotency before dispatching here

## Browser engine

Default: `agent-browser` (per the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`)). Used ONLY if the user has no Supabase account and chooses guided signup. The rest is CLI.

## Flow

### Step 1: Account check

Ask via `AskUserQuestion`: "Do you have a Supabase account?"

- yes: run `supabase login` (CLI opens browser tab for auth; user pastes token). Proceed.
- no: open `https://supabase.com/dashboard` via `agent-browser` for guided signup. Wait for confirmation, then `supabase login`.

### Step 2: Create or pick a project

Ask: "Create new project for this fork, or link an existing one?"

- create: ask for org slug, project name, region (default `us-east-1`), DB password (mask in prompt). Run `supabase projects create "<name>" --org-id <org> --region <region> --db-password "<pwd>"`. Capture `project_ref` from output.
- link: ask for `project_ref` directly. Validate with `supabase projects api-keys --remote=<ref>` (non-zero exit means wrong ref or no access).

### Step 3: Link the project

```bash
supabase link --project-ref <ref>
```

If repo already linked to a different ref, `supabase link` will overwrite `.supabase/`. Ask before overwriting.

### Step 4: Pull remote keys

**VERIFY at build time:** confirm the exact CLI flags via `supabase projects api-keys --help` BEFORE relying on output structure. Expected:

```bash
supabase projects api-keys --remote=<ref> --reveal --output json
```

Take the keys of type `publishable` and `secret` named `default`; never the legacy `anon` and `service_role`, which Supabase is retiring. If the project has none, create them in Settings, API Keys. `--reveal` prints the secret key: send the output to `jq` and into the file, never to the chat.

Inject 3 vars into `apps/web/.env.local` using the read-replace-atomic-write pattern from `scripts/dev-start.sh`. Match by KEY name, preserve all other lines:

- `NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key, sb_publishable_...>`
- `SUPABASE_SERVICE_ROLE_KEY=<secret key, sb_secret_...>`

If any of these already exist with a different value, ASK before overwriting.

After the write, restrict perms so the secret key is not world-readable on shared dev machines:

```bash
chmod 600 apps/web/.env.local
```

### Step 5: Push migrations (guarded)

Pre-check:

```bash
supabase migration list --remote=<ref>
```

If the list is empty AND the local repo has migrations in `supabase/migrations/`: ask "Push N migrations to remote? (y/n)". On yes: `supabase db push --remote=<ref>`.

If the remote already has migrations: ASK. Do not auto-push (risk of destructive ordering).

### Step 6: Set `ALLOWED_ORIGINS` for the Edge Functions

Without it `redeem-sign-up-code`, `storage-*`, `send-welcome-email`, `send-organization-invitation` and `resend-webhook` do not start, so sign-ups, uploads, the welcome email and invitations fail. State the project ref, show the origins, and get a yes first:

```bash
supabase secrets set ALLOWED_ORIGINS="http://localhost:<app-port>" --remote=<ref>
```

- `<app-port>` is the port of `site_url` in `supabase/config.toml`: each project has its own.
- Every origin whose browser calls this project, comma-separated: scheme and host, no path, no trailing slash, never `*`. Leave `localhost` out of a production project.
- The command replaces the whole value. Once the deployed URL exists, run it again with the full list (`/setup-vercel` step 4).

Complete [provider setup step 4c](../setup-providers/SKILL.md#step-4c-auth-hook-enable-remote-manual) before reporting Supabase ready.

### Step 7: Update `.claude/rules/supabase-project.md`

Read the file first. Locate the `## Preview / Staging` section. Verify it still has `<FILL_IN>` placeholders. If yes, replace:

- `Project ID:` <- `<ref>`
- `URL:` <- `https://<ref>.supabase.co`
- `Publishable Key:` <- the publishable key

If the section already has real values (not FILL_IN), ASK before overwriting. Production section stays FILL_IN regardless.

## Smoke

After flow:

- `bash "$(git rev-parse --show-toplevel)/.claude/skills/setup-providers/scripts/smoke.sh" check_env_var NEXT_PUBLIC_SUPABASE_URL` returns SET
- Sign-up form on `http://localhost:<app-port>/sign-up` (run `pnpm dev`) creates a row in remote `auth.users` (visible at `https://<ref>.supabase.co/project/<ref>/auth/users`)
- `supabase projects list` shows the project ref linked
- `supabase secrets list --remote=<ref>` lists `ALLOWED_ORIGINS`

## Cross-references

- Orchestrator: `.claude/skills/setup-providers/SKILL.md`
- Env injection pattern source: `scripts/dev-start.sh`
- Project rule: `.claude/rules/supabase-project.md`
