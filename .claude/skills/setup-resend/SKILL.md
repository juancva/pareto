---
name: setup-resend
description: Use when wiring Resend transactional email to a fork of this template: API key, domain DNS via Vercel CLI, verification poll, and the auth email hook. Triggers on /setup-resend or dispatch from /setup-providers. DNS detail in reference/dns.md. Also discoverable as: setupresend, resend-config, connect-resend, email-setup.
aliases: [setup-resend, setupresend, resend-config, connect-resend, email-setup]
model: sonnet
category: 5
---

## Role

You are a Resend Wiring Specialist. Connect Resend to a fork of this template end-to-end: API key in `supabase/functions/.env`, domain verified via Vercel DNS, and the Send Email Hook on so auth emails actually send.

## Category (Thariq)

Category 5: scaffolds the Resend + DNS + auth hook triangle for the fork.

## Gotchas

1. **Resend dashboard UI may change.** Creating an API key today probably requires a browser visit (no public CLI). If `agent-browser` snapshot breaks, fall back to manual paste: prompt user to create the key and paste it. Never block on a stale UI selector.
2. **DNS verification can take 5+ minutes.** Resend's API returns `not_started` for up to 60 minutes on slow resolvers. If timeout (5 min poll), do not report it as ready: list the records that are still pending, and run the skill again later.
3. **The auth hook is on only locally.** `supabase/config.toml` enables it for local Supabase. A hosted project does not read that and needs Step 4.
4. **Do not add an SMTP block to `config.toml`.** The hook replaces SMTP (ADR-0126), and local mail must stay in Mailpit.
5. **Browser session cleanup.** If `agent-browser` opened a session to the Resend dashboard, close it (`agent-browser close`) and clear cookies for that session name at the end. Otherwise long-lived sessions leak between users.

## When to Use

- Standalone: user runs `/setup-resend`
- Dispatched: `/setup-providers --as-substep`
- Again after a DNS timeout: `GET /domains` of the Resend API returns the domain and its records

## When NOT to Use

- Project uses a different email provider (Postmark, SES): out of scope
- `RESEND_API_KEY` already set AND domain already verified (orchestrator handles idempotency)

## Browser engine

Default: `agent-browser` (per the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`)). Used for API key creation in the Resend dashboard (no public CLI for key creation). Fall back to `claude --chrome` only if 2FA is required (signal b).

## Flow

### Step 1: Account + API key

Ask via `AskUserQuestion`: "Do you have a Resend account?"

- yes: proceed
- no: open `https://resend.com/signup` via `agent-browser`, wait for confirmation, then proceed

Look for a key before you create one:

```bash
ENV_LOCAL_PATH=supabase/functions/.env bash "$(git rev-parse --show-toplevel)/.claude/skills/setup-providers/scripts/smoke.sh" check_env_var RESEND_API_KEY
```

If it returns SET, reuse that key, leave `RESEND_FROM_EMAIL` as it is and go to Step 2. Create another key only when the user asks to replace it.

If it returns MISSING, create the key:

1. Try `agent-browser` automation: navigate to `https://resend.com/api-keys`, click "Create API Key", set name "<App> Fork <date>", scope "Sending access", capture the key.
2. If automation fails (UI changed): prompt user "Paste your API key (Sending access)". Validate: starts with `re_` and length > 20.

Write `RESEND_API_KEY=<key>` to `supabase/functions/.env` (using read-replace-atomic-write pattern). `pnpm dev:start` creates that file with its signing secret: if it is missing, run that first instead of creating it by hand. Also write `RESEND_FROM_EMAIL=noreply@mail.<domain>` (placeholder until Step 2 confirms domain). After write: `chmod 600 supabase/functions/.env`.

> WARNING: Do NOT enable `set -x` (bash trace) anywhere in this step. Any subsequent `curl -H "Authorization: Bearer $RESEND_SETUP_KEY" ...` (Step 3 verification poll, manual debugging) expands the header inline in trace output and the key leaks to stdout. If debugging, prefer `curl -v` (suppresses auth headers) or unset the variable name after use.

### Step 2: Domain + DNS

Ask: "What's your domain? (e.g., myapp.com)"

The key of the app can only send: Resend answers `401 restricted_api_key` when it calls `/domains`. For Steps 2 and 3 create a second key named "<App> setup <date>" with scope "Full access". Keep it in a file with mode 600 outside the repo, read it into `RESEND_SETUP_KEY` in each command, and never write it to `supabase/functions/.env`. Step 5 deletes it.

DNS detail (register domain, SPF/DKIM/MX records per provider, troubleshooting) lives in
`reference/dns.md` (repo-relative). Read it and execute Steps A-B against the user's domain + setup
key, then return here for the verification poll.

### Step 3: Verification poll (timeout-aware)

Poll Resend API `GET /domains/{id}` every 30s for up to 5 minutes (10 attempts):

```bash
for i in $(seq 1 10); do
  status=$(curl --max-time 30 -s -H "Authorization: Bearer $RESEND_SETUP_KEY" \
    "https://api.resend.com/domains/$DOMAIN_ID" | jq -r '.status')
  if [ "$status" = "verified" ]; then break; fi
  sleep 30
done
```

If timeout: tell the user which records are still propagating and stop. Running the skill again continues here.

If verified: continue.

### Step 4: Emails in the hosted project

Follow steps 3 and 4 of `docs/integrations/email-resend.md`: deploy `send-email-hook` and `send-welcome-email`, set their secrets, and turn on the Send Email hook in the dashboard. State the project ref and get a yes before you run it. Then do step 5 of that doc to check it.

Without a hosted project yet, skip this and tell the user it is pending.

### Step 5: Cleanup

Delete the setup key in the Resend dashboard and its file, also when you stop before the domain is verified. A key that can change every domain must not outlive the setup.

If `agent-browser` was used:

```bash
agent-browser close --session pareto-setup-resend
agent-browser cookies clear --session pareto-setup-resend
```

## Smoke

- `ENV_LOCAL_PATH=supabase/functions/.env bash "$(git rev-parse --show-toplevel)/.claude/skills/setup-providers/scripts/smoke.sh" check_env_var RESEND_API_KEY` returns SET
- Resend API `GET /domains/{id}` returns `status: verified`
- After Step 4: a password reset on the deployed app with a real account arrives from the new domain (manual ack via `AskUserQuestion`: "Did you receive the email? (yes/no)")
- If Resend dashboard has a "last sent" endpoint: query to verify without user in loop

## Cross-references

- Orchestrator: `.claude/skills/setup-providers/SKILL.md`
- DNS reference: `reference/dns.md`
- Email guide: `docs/integrations/email-resend.md`
- Browser engine: the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`)
