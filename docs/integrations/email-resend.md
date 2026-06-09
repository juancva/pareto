---
TITLE: Email integration (Resend)
AI_CONTEXT: Load when working on email flows, debugging deliverability, planning Resend setup at fork-time, writing or running automated email tests, or guiding a human through manual email testing. Contains the verified limits, restrictions, AI/human action map, and the Send Email Hook architecture.
DEPENDENCIES:
  - ./setup-providers.md
  - ../operations-sop/email-resend-setup.md
  - ../decisions/0126-send-email-hook-migration.md
  - ../../apps/web/lib/email/index.ts
  - ../../supabase/functions/send-email-hook/index.ts
  - ../../supabase/config.toml
TECH: [resend, supabase, deno]
STATUS: implemented
---

# Email integration (Resend)

This template ships with Resend as the email provider. As of ADR-0126, ALL email (GoTrue auth emails AND the welcome email) flows through a unified architecture:

- **GoTrue auth emails** (signup confirmation, password recovery, magic link, email change, reauthentication): rendered and routed by the `send-email-hook` Deno Edge Function.
- **Welcome email** (app-side, post-signup): sent by `apps/web/lib/email/index.ts` via the Resend SDK.
- **Routing switch** (`LOCAL_EMAIL_CAPTURE`): one env var routes both paths to Mailpit (local capture) or Resend (real delivery).

This doc is the SSoT for what AI agents must know when (a) automating fork-time setup, (b) writing or running automated email tests, or (c) coaching a human through a manual email test. **Every claim below cites an official Resend source.** Anything not on resend.com is excluded on purpose; assumed limits cause silent test failures.

## TL;DR for AI at fork-time

A fresh Resend account on the Free plan can ONLY email the account owner's address until a custom domain is added AND DNS-verified. Until then, automated tests addressed to arbitrary emails will silently bounce (the API returns 200; the email never lands). Plan setup accordingly: verify a domain first, OR design tests against the account owner's email + the `*@resend.dev` test addresses.

## Free plan limits (current)

| Limit | Value | Source |
|---|---|---|
| Emails per day | 100 | [pricing](https://resend.com/pricing) |
| Emails per month | 3,000 | [pricing](https://resend.com/pricing) |
| Verified domains | 1 | [pricing](https://resend.com/pricing) |
| Email log retention | 30 days | [pricing](https://resend.com/pricing) |
| API rate limit | 5 requests / second / team | [api-reference/rate-limit](https://resend.com/docs/api-reference/rate-limit.md) |
| Max recipients per email | 50 | [llms-full](https://resend.com/docs/llms-full.txt) |
| Max emails per batch request | 100 | [llms-full](https://resend.com/docs/llms-full.txt) |

Over the rate limit, Resend returns **HTTP 429** with code `rate_limit_exceeded` and headers `ratelimit-limit`, `ratelimit-remaining`, `ratelimit-reset`, `retry-after` ([IETF draft 6](https://resend.com/docs/api-reference/rate-limit.md)).

## Domain-verification effects (the main fork-time trap)

> By default, you can only send emails to your own email address. To send to other addresses, you must add a custom domain to your Resend account.
> -- [Resend docs (llms-full.txt)](https://resend.com/docs/llms-full.txt)

Concretely:

- **Before a custom domain is verified:** the API accepts sends to any address but only ACTUALLY delivers to the address that owns the Resend account. Sends to other addresses return success and go nowhere visible. There is no error.
- **After a custom domain is verified:** sends to any address work normally, subject to the free-plan daily/monthly cap.
- Resend does NOT use the words "sandbox" or "test mode" for this restriction; it is described as the default limitation lifted by domain verification. Do not search the docs for "sandbox".

### The default sender: `onboarding@resend.dev`

Resend ships a sender that requires no domain setup, addressed as `onboarding@resend.dev`. The same domain-verification restriction applies to it: you can only deliver to the account-owner address ([llms-full.txt](https://resend.com/docs/llms-full.txt)). Useful for the very first smoke test on a fresh fork.

## Test addresses for automated bounce / complaint flows

Resend provides four addresses that DELIVER a simulated outcome instead of trying to reach a real inbox. Use these in automated tests:

| Address | Simulates |
|---|---|
| `delivered@resend.dev` | Successful delivery |
| `bounced@resend.dev` | Hard bounce |
| `complained@resend.dev` | Spam complaint |
| `suppressed@resend.dev` | Suppression list hit |

Source: [send-test-emails](https://resend.com/docs/dashboard/emails/send-test-emails.md).

## Tooling: CLI and MCP (fork-time automation)

| Tool | What it can do at fork-time | Source |
|---|---|---|
| `resend-cli` (`npm i -g resend-cli`) | Create domain, retrieve DNS records, trigger verification, create API keys, send test emails, manage contacts / broadcasts / webhooks. | [docs/cli](https://resend.com/docs/cli.md) |
| `resend-mcp` (official MCP, `npx -y resend-mcp`) | Same surface as the CLI for an AI agent: domain creation/verification, API keys, send/list/cancel emails, webhooks, segments. | [docs/mcp-server](https://resend.com/docs/mcp-server.md) |

Install MCP for Claude Code:
```
claude mcp add resend -e RESEND_API_KEY=re_xxx -- npx -y resend-mcp
```
Source: [docs/mcp-server](https://resend.com/docs/mcp-server.md).

## Fork-time setup: what AI automates vs what humans must do

Based ONLY on what is officially documented at the URLs above:

**AI can automate (CLI or MCP):**
- Create the domain in Resend (`resend domains create --name mail.example.com`).
- Read the DNS records Resend requires (`resend domains get <id>`).
- Trigger verification once DNS propagates (`POST /domains/:id/verify`).
- Create an API key with the correct scope.
- Configure `apps/web/.env.local` with `RESEND_API_KEY` + `RESEND_FROM_EMAIL`.
- Send the first smoke email via `resend emails send`.

**Humans (or a separate DNS-provider CLI) must:**
- Add the DNS records to the DOMAIN REGISTRAR / DNS provider. Resend cannot edit your DNS. ([ai-onboarding](https://resend.com/docs/ai-onboarding.md))
- Exception: if the domain is hosted on Vercel DNS, `vercel dns add ...` automates this; the Pareto SOP `docs/operations-sop/email-resend-setup.md` shows the exact commands. For other registrars (Cloudflare, GoDaddy, Namecheap, etc.), use their CLI/API or add the records manually.
- Wait for DNS propagation (minutes to hours depending on TTL).

## Implications for AUTOMATED tests in this template

- **Local automated tests must NOT depend on Resend delivery to arbitrary addresses on the free plan unless the domain is verified.** The two E2E specs in `apps/web/tests/e2e/auth/` (`signup-direct-entry`, `password-recovery`, `email-change`) sidestep this by using either (a) the `has_welcome_email` RPC (DB row, no inbox needed) or (b) Mailpit on `:54324` (intercepts ALL local SMTP, no Resend involved).
- **If you write a test that must verify real Resend delivery,** address it to `delivered@resend.dev` and check the Resend dashboard / API, NOT a real inbox. Or, for failure scenarios, use `bounced@resend.dev` / `complained@resend.dev` / `suppressed@resend.dev`.
- **Rate limit in test loops:** 5 req/s per team. If a test triggers many sends in a tight loop, throttle or accept the 429 (Resend returns `rate_limit_exceeded` with `retry-after` headers).

## Implications for HUMAN manual testing

- Manual test of welcome / reset / email-change to a REAL inbox requires either: (a) a verified domain in Resend AND `RESEND_FROM_EMAIL` set to a sender on that domain, OR (b) addressing the test to the Resend account-owner's email and using `onboarding@resend.dev` as sender.
- First send to a real inbox (e.g. Gmail) may land in spam (the sending domain is new). Mark "Not spam" once; later sends route to the inbox.
- The Resend dashboard ([resend.com/emails](https://resend.com/emails)) is the SSoT for delivery status during testing. Free-plan log retention is 30 days; older traces disappear ([pricing](https://resend.com/pricing)).
- Supabase auth has its own rate limit independent of Resend: `max_frequency` in `supabase/config.toml` (default 60s between auth emails to the SAME address). The second request inside the window returns HTTP 200 but sends no email.

## Send Email Hook — how GoTrue auth emails flow (ADR-0126)

The `supabase/functions/send-email-hook/` Edge Function intercepts every GoTrue auth email before delivery. GoTrue POSTs the payload to the function; the function renders a branded React Email template and routes the result.

**Flow:**
```
GoTrue event (signup/recovery/magiclink/email_change/reauthentication)
  -> send-email-hook (Deno Edge Function)
     1. Verify Standard Webhooks HMAC-SHA256 signature (verify_jwt=false)
     2. Validate payload + body-cap (32 KB)
     3. Idempotency: dedup on token_hash + action
     4. Build /confirm URL using NEXT_PUBLIC_SITE_URL (NOT email_data.site_url)
     5. getBrand() -> appName, logoUrl (constant app-assets Storage URL derived from SUPABASE_URL)
     6. Select React Email template by action type, render to HTML
     7. sendViaTransport():
        LOCAL_EMAIL_CAPTURE=true  -> Mailpit raw SMTP (Deno.connect, local only)
        otherwise                 -> Resend via _shared/email.ts
```

**Key architecture points:**

| Point | Detail |
|---|---|
| URL base | `NEXT_PUBLIC_SITE_URL` (the app, e.g. `localhost:3000`), never `email_data.site_url` (the GoTrue API origin, e.g. `:54321`) |
| Auth | Standard Webhooks signature only; `verify_jwt=false` in `[functions.send-email-hook]` |
| `reauthentication` type | Maps to `type=magiclink` in `/confirm` (VALID_OTP_TYPES does not include `reauthentication`) |
| Logo | Constant Storage object `app-assets/branding/email-logo.png`; `getBrand()` derives the absolute URL from `SUPABASE_URL` at runtime (ADR-0130) |
| Sender | `"${appName} <address>"` built from `getBrand().appName` + `RESEND_FROM_EMAIL` |
| Error policy | Any failure returns 5xx (GoTrue retries); NEVER returns 200 on failure |

**Mailpit transport (local only):** Standard Deno SMTP libs refuse plaintext/no-TLS sockets. The function uses `rawSmtpSend()` (bare `Deno.connect` SMTP conversation). macOS: `host.docker.internal:54325`. Linux: override with `MAILPIT_HOST` env var.

**Env sourcing gotcha:** The bundled edge runtime reads env from the shell at `supabase start`, NOT from `supabase/functions/.env`. `scripts/dev-start.sh` sources `supabase/functions/.env` before calling `supabase start`. A `docker restart` of the edge container reloads code but NOT env; use `supabase stop && supabase start` for env changes.

**Production activation (not automatic):** `config.toml` wires the hook for local dev only. For a hosted project: (1) `supabase functions deploy send-email-hook`, (2) `supabase secrets set SEND_EMAIL_HOOK_SECRET=v1,whsec_...`, (3) enable the hook in Dashboard > Authentication > Hooks > Send Email. See ADR-0126 for the full checklist.

Full architecture, URL reconstruction table, and alternative decisions: `docs/decisions/0126-send-email-hook-migration.md`.

## Project-side configuration

- `apps/web/.env.local` (gitignored): `RESEND_API_KEY=re_...`, `RESEND_FROM_EMAIL=no-reply@<verified-domain>`, and `LOCAL_EMAIL_CAPTURE=false` (or `true` to route all email to Mailpit).
- `supabase/functions/.env` (gitignored): `SEND_EMAIL_HOOK_SECRET=v1,whsec_...`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `LOCAL_EMAIL_CAPTURE`, `NEXT_PUBLIC_SITE_URL`.
- `apps/web/lib/email/index.ts` reads `RESEND_API_KEY` and `RESEND_FROM_EMAIL`. When `RESEND_API_KEY` is unset, it logs to the dev console (zero-config local dev) instead of calling Resend.
- `supabase/config.toml` `[auth.email.smtp]`: ships DISABLED for local dev (the hook handles all auth email). Enable for production fork-time custom SMTP if not using the hook.
- `apps/web/lib/env.ts` declares `RESEND_API_KEY` and `RESEND_FROM_EMAIL` as optional, so missing values do not crash the app.

## Keeping this doc current

Edit-time rule `.claude/rules/email-integration-sync.md` fires when `apps/web/lib/email/**`, `apps/web/app/api/auth/post-signup-email/**`, or the `[auth.email]` / `[auth.rate_limit]` sections of `supabase/config.toml` change, and reminds you to update this doc + the SOP. Re-validate the limits table against [resend.com/pricing](https://resend.com/pricing) and [resend.com/docs/api-reference/rate-limit.md](https://resend.com/docs/api-reference/rate-limit.md) at least once per quarter; Resend revises plans.

## See also

- Send Email Hook architecture: `../decisions/0126-send-email-hook-migration.md`
- Setup walkthrough (DNS, verification, env): `../operations-sop/email-resend-setup.md`
- Auth rate limits and LOCAL_EMAIL_CAPTURE switch: `../operations-sop/auth-rate-limits.md`
- Fork-time provider orchestration: `./setup-providers.md`
- Authoritative Resend docs index: [resend.com/docs](https://resend.com/docs)
