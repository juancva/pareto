---
name: setup-providers
description: Use when post-fork wiring Supabase remote + Vercel + Resend so pnpm dev:start boots cleanly. Triggers on: /setup-providers, connect-providers, post-fork-setup. CLI-first orchestrator with .pareto/setup-state.json resume. Also discoverable as: setup, setuproviders, connectproviders, postforksetup, connect-providers, post-fork-setup.
aliases: [setup-providers, setuproviders, setup, connect-providers, connectproviders, post-fork-setup, postforksetup]
model: sonnet
category: 5
---

## Role

You are a Fork Setup Orchestrator. Guide the user through connecting Supabase (remote), Vercel, and Resend after cloning this template, so `pnpm dev:start` boots without manual env plumbing. CLI-first; browser only when the provider forces it.

## Category (Thariq)

**Category 5: Code Scaffolding & Templates.** This skill scaffolds project state (env vars, linked projects, verified domain) end-to-end. Not a one-shot generator; an interactive orchestrator with resume.

## Gotchas

See `references/gotchas.md` for the full set. Top 3:

1. **State file is metadata-only.** `.pareto/setup-state.json` NEVER contains secrets. Secrets go to `apps/web/.env.local`. `scripts/state.sh` refuses writes matching API key / JWT / password regex.
2. **Sub-skill missing.** `/setup-supabase`, `/setup-vercel`, and `/setup-resend` all exist. If one is unexpectedly absent, surface clearly and continue to the next provider: do not crash, do not fabricate steps.
3. **Idempotency is mandatory.** If `apps/web/.env.local` already has non-localhost `NEXT_PUBLIC_SUPABASE_URL`, or `.vercel/` exists, or `RESEND_API_KEY` is set: ASK before overwriting. Never silently clobber.

## When to Use

- Just cloned this template and need to wire it to real provider accounts before first `pnpm dev:start`
- Resuming a previously interrupted setup (`--resume` reads state file)
- Re-provisioning a specific provider after rotation (`--only=supabase|vercel|resend`)

## When NOT to Use

- Local-only iteration (no remote providers needed): just run `pnpm dev:start` directly
- All three providers already configured and working: nothing to do
- Upgrading an existing fork's framework versions: out of scope
- Production deploy / DNS / Stripe / mobile-only setup: out of scope (deferred to v2; see ADR-0106)

## Browser engine

Default: `agent-browser` (per the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`; the repo rule file moved to `_archived/.claude/rules/`) and ADR-0105).
Fallback to `claude --chrome` ONLY if one of the 4 signals fires: (a) captcha in flow, (b) 2FA visible code required, (c) extracting UI state that already depends on a logged-in human session, (d) provider blocks headless. Cite the signal at the call site.

## State file schema

Location: `.pareto/setup-state.json` (gitignored). Metadata only; no secrets.

```json
{
  "version": "1",
  "started_at": "ISO8601",
  "backend": "supabase|gcp|convex|other|null",
  "providers": {
    "supabase": { "status": "pending|ready|skipped|error|external", "project_ref": null, "url": null, "last_smoke_at": null },
    "vercel":   { "status": "pending|ready|skipped|error|external", "project_id": null, "preview_url": null, "last_smoke_at": null },
    "resend":   { "status": "pending|ready|skipped|error|pending_dns", "domain": null, "domain_verified_at": null, "last_smoke_at": null }
  }
}
```

`backend` is set by `/start-here` at fork-creation time (the chosen data layer); `null`/absent if the fork was created without `/start-here`. Metadata only, like the rest of the file.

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

### Step 3b: Brand configuration (email-activation)

Email content (auth templates + welcome) is brand-driven, never hardcoded. Collect brand BEFORE the Resend dispatch: the sending domain derives `RESEND_FROM_EMAIL`, which Resend needs.

`AskUserQuestion` x3, each seeded with the current value so the user can accept the default:

| Prompt | `app_settings` key | Used by |
|---|---|---|
| App name (e.g. "Acme") | `app_name` | welcome email + baked auth templates |
| Support email (e.g. "support@acme.com") | `support_email` | baked auth templates footer |
| Sending domain (e.g. "mail.acme.com") | (none; -> env) | derives `RESEND_FROM_EMAIL=noreply@<domain>` |

The rows already exist (seeded in `supabase/seed.sql` with defaults `"Pareto"` / `"support@example.com"`, `is_public=true`). You are UPDATING them. Skip any prompt whose value is already non-default unless `--force`.

Persist them:
- **Local:** direct SQL, because `upsert_app_setting()` gates on `is_admin()` and a fresh local DB has no admin session:
  ```bash
  psql "$SMOKE_DB_URL" -c "SELECT upsert_app_setting('app_name', to_jsonb('Acme'::text), NULL, 'string', true);" \
    2>/dev/null \
  || psql "$SMOKE_DB_URL" -c "UPDATE app_settings SET value = to_jsonb('Acme'::text) WHERE key='app_name';"
  ```
  (the `||` UPDATE fallback is the local path; the RPC succeeds only if you run it inside an authenticated admin session).
- **Linked:** call `upsert_app_setting()` while authenticated as the first admin user, or run the equivalent `UPDATE` in the Studio SQL editor.

SECURITY: these are public brand values (`is_public=true`), not secrets. The sending domain may be recorded in the state file as metadata; the derived `RESEND_FROM_EMAIL` goes to `.env.local`, never the state file.

### Step 4: Dispatch sub-skills (sequential)

For each provider in order `supabase → vercel → resend`:

1. Read state. If `status: ready` or `external` (and not `--force`), skip.
2. Dispatch the sub-skill with the `--as-substep` flag and write a context brief to `/tmp/setup-providers-context.md` (so the sub-skill knows it is orchestrated, not standalone).
3. If the sub-skill is unexpectedly absent, surface: `Sub-skill /setup-{provider} not found.` Continue to next provider; mark current as `pending`.
4. After sub-skill returns, parse its exit status and update state via `scripts/state.sh`.
5. Run the provider-specific smoke check (sub-skill defines it).

Sequential is mandatory: Vercel needs Supabase env vars before it can deploy; Resend needs Vercel for DNS (if Vercel manages domain).

### Step 4b: Email activation (templates + transport + optional webhook)

Runs after Resend is `ready`. Local stays Mailpit throughout (ADR-0109): nothing here points local at Resend.

**1. Bake auth templates.** GoTrue cannot inject brand at render time, so brand is baked into the `.html` outputs (gitignored; sources `.html.tmpl` are tracked):

```bash
bash .claude/skills/setup-providers/scripts/build-auth-templates.sh
# reads app_name + support_email from get_public_app_settings() (Step 3b)
```

Local GoTrue reload gotcha: `supabase db reset` does NOT reload GoTrue's `config.toml` (the `[auth.email.template.*]` content_path). After a (re-)bake, run `supabase stop && supabase start` so GoTrue serves the new templates locally. A fresh `pnpm dev:start` already starts GoTrue clean.

**2. Transport wiring (forker default = native integrations).** Neither integration touches `config.toml`, so local Mailpit is preserved.

- **Auth SMTP** (signup confirm, recovery, email change, magic link): connect the **native Resend -> Supabase integration** (1-click OAuth on the linked project). Scriptable alternative (only if the forker prefers it, and only then is `SUPABASE_ACCESS_TOKEN` required): Management API `PATCH /v1/projects/{ref}/config/auth` with the Resend SMTP block.
- **App email key** (`RESEND_API_KEY` for the welcome seam): connect the **native Resend -> Vercel integration** and mark the key **Production-only** (Preview deploys must never send real mail).

**3. Track C webhook (OPTIONAL).** Prompt: "Enable email delivery webhooks? (delivery/bounce/open observability; also the reusable secure-webhook reference)."

- **Yes:**
  ```bash
  resend webhooks create \
    --endpoint "https://<ref>.supabase.co/functions/v1/resend-webhook" \
    --events email.delivered,email.bounced,email.complained,email.opened
  # capture the signing secret it returns (whsec_...), then:
  supabase secrets set RESEND_WEBHOOK_SECRET=<secret> --project-ref <ref>
  supabase functions deploy resend-webhook --project-ref <ref>
  ```
- **No:** skip cleanly. Email still works (welcome + auth send without it). Do not deploy `resend-webhook`.

**4. Deploy.** `supabase functions deploy send-email --project-ref <ref>` always; `resend-webhook` only if Track C was enabled above.

### Step 4c: Auth hook enable (remote, manual)

The `app_role` JWT claim hook (`public.custom_access_token_hook`, ADR-0129) ships enabled for
local in `config.toml`, but **remote projects need a manual dashboard step** (the Management API
exposes no stable toggle for it as of 2026-06):

1. Dashboard > Authentication > Hooks > "Customize Access Token (JWT) Claims" > select
   `public.custom_access_token_hook` > Enable. The migration already created the function + grants.
2. Verify: `SUPABASE_API_URL=https://<ref>.supabase.co SMOKE_CLAIM_EMAIL=<real-user> SMOKE_CLAIM_PASSWORD=<pwd> bash scripts/smoke.sh smoke_app_role_claim` (defaults target local with seed creds).

If skipped, **admins are locked out of `/admin`**: the proxy edge-gate is fail-safe (absent
claim = non-admin, ADR-0129), so it bounces real admins to the portal until the hook is enabled.
Standard users and login redirects keep working (`requireRole` + `resolveRedirectByRole` remain
the floor), which hides the breakage. ALWAYS surface this step in the final summary as a
`next action` when it cannot be verified.

### Step 5: Final summary

Print a 3-row table: provider, status, next action (if any). Surface unresolved items (e.g., `resend: pending_dns: re-run with --only=resend after DNS propagation`). Cite the state file path so the user can inspect.

## Flags

| Flag | Effect |
|---|---|
| `--dry-run` | List 3 providers with status `pending`, show steps that WOULD run, write nothing |
| `--resume` | Skip providers already at `status: ready` in the state file |
| `--only=supabase\|vercel\|resend` | Run a single provider; skip the others |
| `--only=templates` | Re-bake auth email templates only (Step 4b.1) after a brand change; skips all providers |
| `--only=brand` | Re-run brand prompts (Step 3b) only; skips all providers |
| `--force` | Overwrite existing config without prompting (DANGEROUS; use only when re-provisioning) |

## Smoke

After full run:
- `.pareto/setup-state.json` exists with all 3 providers at `status: ready` (or `pending_dns` for Resend if DNS still propagating)
- `apps/web/.env.local` has: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- `pnpm dev:start` boots without "Missing env var" warnings
- Sign-up form on `http://localhost:3000/sign-up` creates a row in remote Supabase auth.users AND triggers a Resend email to the test address

Email smoke (after Step 4b):
- Local: `bash scripts/smoke.sh smoke_email local` -> signs up a throwaway address, asserts the baked brand string lands in Mailpit (`:54324`). Proves templates + local transport.
- Staging (opt-in, sends real mail): `RESEND_API_KEY=... RESEND_FROM_EMAIL=... bash scripts/smoke.sh smoke_email staging` -> sends a branded test to `delivered@resend.dev` via the Resend CLI and reads it back. Proves the remote transport.

JWT claim smoke (after Step 4c, or anytime locally):
- `bash scripts/smoke.sh smoke_app_role_claim` -> logs in (seed creds by default) and FAILS LOUDLY when the JWT lacks the `app_role` claim, with the exact remediation per environment (local: `supabase stop && supabase start`; remote: manual dashboard enable). See `references/gotchas.md` G6.

Dry-run smoke: `/setup-providers --dry-run` prints 3 providers with status `pending`, lists planned steps, does NOT touch `.env.local`, `.vercel/`, or `.pareto/`.

## Cross-references

- Plan: `~/.claude/plans/ya-enchanted-bird.md`
- Email activation (Step 3b + 4b): ADR-0111 `docs/decisions/0111-email-activation-and-dry-strategy.md`; transport split + Mailpit-local: ADR-0109. Bake script: `scripts/build-auth-templates.sh`.
- Tooling CLI-first (resend CLI for webhooks + smoke): `~/.claude/CLAUDE.md` § Tool integration (CLI over MCP; the repo rule file moved to `_archived/.claude/rules/tool-cli-first-policy.md`)
- Browser policy: the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`; the repo rule file moved to `_archived/.claude/rules/`) + `docs/decisions/0105-browser-engine-policy.md`
- v1 scope decision: `docs/decisions/0107-setup-providers-v1-scope.md` (Phase 4.5 of plan)
- Sub-skills (dispatched via `--as-substep`): `.claude/skills/setup-supabase/`, `.claude/skills/setup-vercel/`, `.claude/skills/setup-resend/`. DNS detail: `.claude/skills/setup-resend/reference/dns.md`.
- Env injection pattern: `scripts/dev-start.sh:369-423`
- Gotchas detail: `references/gotchas.md`
