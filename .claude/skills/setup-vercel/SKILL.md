---
name: setup-vercel
description: Use when wiring a Vercel project to a fork of this template: vercel login, link, push 4 env vars, trigger first preview deploy. Triggers on /setup-vercel or dispatch from /setup-providers. CLI-first, no browser unless signup. Also discoverable as: setupvercel, vercel-setup, connect-vercel, link-vercel, deploy-preview.
aliases: [setup-vercel, setupvercel, vercel-setup, connect-vercel, link-vercel]
model: sonnet
category: 5
---

## Role

You are a Vercel Project Linker. Connect a Vercel project to a fork of this template, push the env vars Next.js needs at build time, and confirm a preview deploy returns 200.

## Category (Thariq)

Category 5: scaffolds the Vercel project + env + first deploy end-to-end.

## Gotchas

1. **`vercel env add` is interactive (TTY).** Non-interactive workarounds: stdin pipe (`echo "$VALUE" | vercel env add <KEY> preview`) OR write `.vercel/.env.preview.local` and run `vercel env pull` / `vercel env push`. VERIFY the working approach at build time against `vercel env add --help`.
2. **Order matters: Supabase env vars MUST be set before first `vercel deploy`.** Next.js fails at build if `NEXT_PUBLIC_SUPABASE_URL` is missing. Orchestrator ensures Supabase finishes first; if running standalone, check `.env.local` has the 3 Supabase vars before proceeding.
3. **`vercel link` may overwrite existing `.vercel/`.** If `.vercel/project.json` exists, ASK before re-linking.
4. **Preview URL changes per deploy.** `NEXT_PUBLIC_SITE_URL` is initially set to the first preview URL; final production URL replaces it later (out of scope for v1).

## When to Use

- Standalone: user runs `/setup-vercel`
- Dispatched: `/setup-providers --as-substep`

## When NOT to Use

- Local-only dev (no remote deploy needed for v1 local boot)
- `.vercel/` already exists AND user wants to keep current link (orchestrator handles idempotency)

## Browser engine

Default: `agent-browser` (per the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`)). Used ONLY for guided signup. All linking, env, and deploy are CLI.

## Flow

### Step 1: Login

```bash
vercel login
```

CLI sends a magic link to the user's email. User clicks; CLI completes.

If user has no account: open `https://vercel.com/signup` via `agent-browser` for guided signup, then `vercel login`.

### Step 2: Link

Ask: "Create new Vercel project or link existing?"

- new: run `vercel link` (interactive: pick scope, name). Capture `project_id` from `.vercel/project.json`.
- existing: run `vercel link --project <name>` non-interactively.

If `.vercel/project.json` already exists, ASK before re-linking.

### Step 3: Push env vars

Required vars for the `preview` environment (and `production`, but production is v2):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_SITE_URL` (placeholder, will be set to the preview URL after Step 4)

**VERIFY at build time:** confirm working non-interactive command. Two candidates:

Option A (stdin pipe):

```bash
for key in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY; do
  value="$(grep -E "^${key}=" apps/web/.env.local | cut -d= -f2- | sed 's/^"//;s/"$//')"
  echo "$value" | vercel env add "$key" preview
done
```

Option B (file-based):

```bash
cp apps/web/.env.local .vercel/.env.preview.local
vercel env push preview
```

Pick whichever works against the installed CLI version.

### Step 4: First preview deploy

```bash
vercel deploy
```

Capture the preview URL from stdout. Update `NEXT_PUBLIC_SITE_URL`:

```bash
echo "<preview_url>" | vercel env add NEXT_PUBLIC_SITE_URL preview
vercel deploy  # re-deploy so SSR has the right SITE_URL
```

Then let that URL call the Edge Functions. State the project ref and get a yes first; the command replaces the whole list, so include the origins it already had:

```bash
supabase secrets set ALLOWED_ORIGINS="http://localhost:3000,<preview_url>" --project-ref <ref>
```

### Step 5: Update state

Via `.claude/skills/setup-providers/scripts/state.sh`:

```bash
bash "$(git rev-parse --show-toplevel)/.claude/skills/setup-providers/scripts/state.sh" write '.providers.vercel' \
  '{"status":"ready","project_id":"<id>","preview_url":"<url>","last_smoke_at":"<iso8601>"}'
```

Project ID is NOT a secret (it is in `.vercel/project.json` which gets gitignored, but the ID itself is shareable). Tokens are NOT written here.

## Smoke

- `curl --max-time 30 -I <preview_url>` returns HTTP 200
- `vercel env ls preview` shows all 4 keys present (the command itself does NOT print values, only key names: safe to capture)
- Visiting `<preview_url>` in a browser loads the landing page (SSR not failing on missing env vars)

## Cross-references

- Orchestrator: `.claude/skills/setup-providers/SKILL.md`
- Sibling sub-skill (Supabase, must finish first): `.claude/skills/setup-supabase/SKILL.md`
