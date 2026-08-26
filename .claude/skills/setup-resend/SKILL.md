---
name: setup-resend
description: Use when wiring Resend transactional email to a fork of this template: API key, domain DNS via Vercel CLI, verification poll, Supabase SMTP config. Triggers on /setup-resend or dispatch from /setup-providers. DNS detail in reference/dns.md. Also discoverable as: setupresend, resend-config, connect-resend, email-setup.
aliases: [setup-resend, setupresend, resend-config, connect-resend, email-setup]
model: sonnet
category: 5
---

## Role

You are a Resend Wiring Specialist. Connect Resend to a fork of this template end-to-end: API key in `.env.local`, domain verified via Vercel DNS, Supabase SMTP pointed at Resend so auth emails actually send.

## Category (Thariq)

Category 5: scaffolds the Resend + DNS + SMTP triangle for the fork.

## Gotchas

1. **Resend dashboard UI may change.** Creating an API key today probably requires a browser visit (no public CLI). If `agent-browser` snapshot breaks, fall back to manual paste: prompt user to create the key and paste it. Never block on a stale UI selector.
2. **DNS verification can take 5+ minutes.** Resend's API returns `not_started` for up to 60 minutes on slow resolvers. If timeout (5 min poll), DO NOT mark `status: ready`. Mark `status: pending_dns` with `domain` and `records[]` in state, surface remaining manual steps, allow `--resume`.
3. **`supabase/config.toml` is pre-built code.** Edits require an authorization comment per `~/.claude/rules/protect-prebuilt-code.md`. Add: `# setup-providers: authorized SMTP config edit by /setup-resend on YYYY-MM-DD`.
4. **`supabase start` must be restarted for SMTP config to take effect.** After editing config.toml, run `pnpm supabase:stop && pnpm supabase:start`. Surface this to the user at the end.
5. **Browser session cleanup.** If `agent-browser` opened a session to the Resend dashboard, close it (`agent-browser close`) and clear cookies for that session name at the end. Otherwise long-lived sessions leak between users.

## When to Use

- Standalone: user runs `/setup-resend`
- Dispatched: `/setup-providers --as-substep`
- Resume after DNS timeout: `/setup-resend --resume` (reads `.pareto/setup-state.json` for prior domain + records)

## When NOT to Use

- Project uses a different email provider (Postmark, SES): out of scope
- `RESEND_API_KEY` already set AND domain already verified (orchestrator handles idempotency)

## Browser engine

Default: `agent-browser` (per the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`; the repo rule file moved to `_archived/.claude/rules/`)). Used for API key creation in the Resend dashboard (no public CLI for key creation: signal c per ADR-0105). Fall back to `claude --chrome` only if 2FA is required (signal b).

## Flow

### Step 1: Account + API key

Ask via `AskUserQuestion`: "Do you have a Resend account?"
- yes: proceed
- no: open `https://resend.com/signup` via `agent-browser`, wait for confirmation, then proceed

API key creation:
1. Try `agent-browser` automation: navigate to `https://resend.com/api-keys`, click "Create API Key", set name "<App> Fork <date>", scope "Sending access", capture the key.
2. If automation fails (UI changed): prompt user "Paste your API key (Sending access)". Validate: starts with `re_` and length > 20.

Write `RESEND_API_KEY=<key>` to `apps/web/.env.local` (using read-replace-atomic-write pattern). Also write `RESEND_FROM_EMAIL=noreply@mail.<domain>` (placeholder until Step 2 confirms domain). After write: `chmod 600 apps/web/.env.local`.

> WARNING: Do NOT enable `set -x` (bash trace) anywhere in this step. Any subsequent `curl -H "Authorization: Bearer $RESEND_API_KEY" ...` (Step 3 verification poll, manual debugging) expands the header inline in trace output and the key leaks to stdout. If debugging, prefer `curl -v` (suppresses auth headers) or unset the variable name after use.

### Step 2: Domain + DNS

Ask: "What's your domain? (e.g., myapp.com)"

DNS detail (register domain, SPF/DKIM/MX records per provider, troubleshooting) lives in
`reference/dns.md` (repo-relative). Read it and execute Steps A-B against the user's domain + API
key, then return here for the verification poll.

### Step 3: Verification poll (timeout-aware)

Poll Resend API `GET /domains/{id}` every 30s for up to 5 minutes (10 attempts):

```bash
for i in $(seq 1 10); do
  status=$(curl --max-time 30 -s -H "Authorization: Bearer $RESEND_API_KEY" \
    "https://api.resend.com/domains/$DOMAIN_ID" | jq -r '.status')
  if [ "$status" = "verified" ]; then break; fi
  sleep 30
done
```

If timeout: mark state `status: pending_dns`, save `domain` and `records[]`, surface to user the records still propagating, exit cleanly. User can re-run with `--resume`.

If verified: continue.

### Step 4: Supabase SMTP config

Edit `supabase/config.toml`. Locate `[auth.email.smtp]` block. If missing, add it. Add the authorization comment above:

```toml
# setup-providers: authorized SMTP config edit by /setup-resend on YYYY-MM-DD
[auth.email.smtp]
host = "smtp.resend.com"
port = 465
user = "resend"
pass = "env(RESEND_API_KEY)"
admin_email = "noreply@mail.<domain>"
sender_name = "<App Name>"
```

Preserve all comments and other sections. Use read-edit-write (do not rewrite the whole file).

Surface to user: "Run `pnpm supabase:stop && pnpm supabase:start` to apply SMTP config locally."

### Step 5: Update state

Via `scripts/state.sh` from orchestrator:

```bash
bash "$(git rev-parse --show-toplevel)/.claude/skills/setup-providers/scripts/state.sh" write '.providers.resend' \
  '{"status":"ready","domain":"<domain>","domain_verified_at":"<iso8601>","last_smoke_at":"<iso8601>"}'
```

NEVER write `RESEND_API_KEY` here. state.sh refuses; if it refuses, the call site has a bug.

### Step 6: Cleanup

If `agent-browser` was used:
```bash
agent-browser close --session pareto-setup-resend
agent-browser cookies clear --session pareto-setup-resend
```

## Smoke

- `bash "$(git rev-parse --show-toplevel)/.claude/skills/setup-providers/scripts/smoke.sh" check_env_var RESEND_API_KEY` returns SET
- Resend API `GET /domains/{id}` returns `status: verified`
- After `pnpm supabase:start` restart: sign-up on `http://localhost:3000/sign-up` with a real email triggers a confirmation email (manual ack via `AskUserQuestion`: "Did you receive the confirmation email? (yes/no)")
- If Resend dashboard has a "last sent" endpoint: query to verify without user in loop

## Cross-references

- Orchestrator: `.claude/skills/setup-providers/SKILL.md`
- DNS reference: `reference/dns.md`
- Protect pre-built code rule: `~/.claude/rules/protect-prebuilt-code.md`
- Browser engine: the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`; the repo rule file moved to `_archived/.claude/rules/`)
