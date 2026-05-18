---
TITLE: Supabase Auth Hooks
AI_CONTEXT: Standard for configuring and implementing Supabase Auth Hooks (Send Email, Send SMS, Custom Access Token, etc.). Required reading before building any Edge Function or DB function that replaces a default Supabase Auth side effect.
DEPENDENCIES:
  - agent-os/standards/integrations/transactional-email.md
  - agent-os/standards/supabase/webhook-handling.md
  - agent-os/standards/supabase/serverless-webhook-reliability.md
  - agent-os/standards/supabase/edge-function-design.md
  - agent-os/standards/supabase/edge-function-organization.md
  - agent-os/standards/supabase/auth-flow.md
  - agent-os/standards/frontend/transactional-email-templates.md
TECH: [supabase, deno, edge-functions]
---

# Supabase Auth Hooks

> Auth Hooks override Supabase Auth side effects. Use the right hook type, sign every HTTPS hook with StandardWebhooks, and keep the hook code thin (render and send only).

> **Enforced by:** Database Principal (DB hooks) and Security Principal (HTTPS hooks).

Supabase Auth Hooks let you replace Supabase's default behavior with your own code. Most common use: replace the default SMTP email sender with a Resend-backed Edge Function so you control templates, deliverability, and observability. Hooks also exist for SMS sending, JWT claim customization, MFA logic, password verification, and pre-creation user checks.

## The 6 hook types

| Hook | Triggers when | Common use case | Type |
|------|---------------|-----------------|------|
| Send Email Hook | Auth needs to email a user (signup, recovery, magic link, invite, email change) | Custom React Email templates via Resend (Pareto canonical) | HTTPS |
| Send SMS Hook | Auth needs to send an SMS (phone OTP) | Use Twilio/MessageBird with custom rate limiting | HTTPS |
| Custom Access Token Hook | Right before a JWT is signed | Add app-specific claims (tenant_id, role, plan_tier) | HTTPS or Postgres function |
| MFA Verification Attempt Hook | User submits MFA factor | Custom risk scoring, lockout policy | HTTPS or Postgres function |
| Password Verification Attempt Hook | User submits password (success or failure) | Account-takeover detection, breach checks | HTTPS or Postgres function |
| Before User Created Hook | Signup is about to create the user row | Domain allowlist, anti-bot, custom validation | HTTPS or Postgres function |

## When to use each

- **Send Email Hook**: Pareto's canonical pattern for auth emails. Replaces the default SMTP. Required for branded transactional email via Resend. See `integrations/transactional-email` for the welcome-vs-confirmation split.
- **Send SMS Hook**: Use only when shipping phone-OTP auth and the default Supabase phone provider does not meet rate or template needs.
- **Custom Access Token Hook**: Use for multi-tenant apps (inject `tenant_id`) or RLS that reads non-default claims. Prefer the Postgres function variant for low latency.
- **MFA Verification Hook**: Use when adding risk-based MFA (block after N failures, geolocation rules).
- **Password Verification Hook**: Use for breach detection (compare hash against HaveIBeenPwned) and audit logging of failed attempts.
- **Before User Created Hook**: Use to gate signups (corporate email allowlist, anti-bot, premium-only).

## Send Email Hook payload shape

```ts
interface SendEmailHookPayload {
  user: {
    id: string;
    email: string;
    // ...other auth.users columns
  };
  email_data: {
    token: string;                 // 6-digit OTP or magic link token
    token_hash: string;            // Hashed variant
    redirect_to: string;           // URL to redirect after verification
    email_action_type:
      | 'signup'
      | 'recovery'
      | 'magiclink'
      | 'invite'
      | 'email_change';
    site_url: string;
    token_new?: string;            // Only for email_change
    token_hash_new?: string;       // Only for email_change
  };
}
```

The hook function switches on `email_action_type` and renders the matching template. See `~/.claude/skills/resend/send-email/references/supabase-edge-functions.md` for the full Edge Function implementation.

## Webhook secret format

Format: `v1,whsec_<base64_secret>`. Example: `v1,whsec_3OrXi3VBwbDuMR7sa+sxrnQGRYf6XzEBV2u5XmJSc1k=`.

Generate via Dashboard ("Generate Secret" button) or CLI:

```bash
echo "v1,whsec_$(openssl rand -base64 64 | tr -d '\n')"
```

Store as `SEND_EMAIL_HOOK_SECRET` env var. The StandardWebhooks library uses this to verify the `webhook-signature` header on every incoming request.

## Local vs production config

**Local** (`supabase/config.toml`):

```toml
[auth.hook.send_email]
enabled = true
uri = "http://host.docker.internal:54321/functions/v1/send-email"
secrets = "env(SEND_EMAIL_HOOK_SECRET)"
```

`host.docker.internal` lets the Supabase Auth container reach functions on your host. Always interpolate secrets with `env(VAR)`: never inline.

**Production**: Dashboard only. There is no CLI for prod hook config (as of 2026-05).

1. Dashboard > Auth > Hooks > Add a new hook
2. Select hook type (Send Email)
3. Choose HTTPS
4. URL: `https://<project>.supabase.co/functions/v1/send-email`
5. Generate Secret > copy
6. Save

Then `supabase secrets set SEND_EMAIL_HOOK_SECRET=<value> --project-ref <ref>`.

## Signature verification

Use the `standardwebhooks` library. Pin version explicitly:

```ts
import { Webhook } from 'npm:standardwebhooks@^1.0.0';

const wh = new Webhook(Deno.env.get('SEND_EMAIL_HOOK_SECRET')!);
const payload = wh.verify(rawBody, {
  'webhook-id': req.headers.get('webhook-id')!,
  'webhook-timestamp': req.headers.get('webhook-timestamp')!,
  'webhook-signature': req.headers.get('webhook-signature')!,
});
```

Reject (HTTP 401) any request missing those three headers. Treat `verify()` errors as 401, not 500: 500 makes Supabase retry, which doubles the email count once the hook is fixed.

## Deploy gotcha: --no-verify-jwt is mandatory

```bash
supabase functions deploy send-email --no-verify-jwt --project-ref <ref>
```

Why: Supabase Auth (not an authenticated end user) calls hook functions. There is no user JWT in the request. Default `verify_jwt = true` returns 401 to Auth itself, breaking all signups silently. Without `--no-verify-jwt`, the hook is invisible to debugging because no error reaches the user.

## Anti-patterns

| Anti-pattern | Why wrong | Fix |
|---|---|---|
| Verifying `Authorization: Bearer` JWT on a hook | Supabase Auth sends no JWT to hooks; check fails always | Use `webhook-signature` via StandardWebhooks |
| Putting business logic in the hook (DB writes, profile updates) | Couples auth to business state; retries multiply side effects | Hook only renders and sends; put logic in DB triggers or app-called Edge Functions |
| Returning 500 on Resend rate limit | Supabase retries; doubles emails after key recovers | Return 200, log error to `webhook_logs`, alert async |
| Hardcoding the secret in `config.toml` | Secret leaks via git; rotation requires code edit | Always `env(SEND_EMAIL_HOOK_SECRET)` |
| Skipping `--no-verify-jwt` on deploy | All hook calls 401 silently | Always include the flag for hook functions |
| Single function handling all `email_action_type` values with no fallback | New Supabase action type ships, hook crashes | Always include `default:` branch that logs and sends a generic fallback |

## Rules

- **Use HTTPS hooks for app-side logic, Postgres function hooks for low-latency, RLS-readable logic** (Custom Access Token, Before User Created).
- **Every HTTPS hook verifies `webhook-signature`** with StandardWebhooks. No exceptions.
- **Hook code stays thin**: render template, send email, log result. Business logic belongs elsewhere.
- **Always deploy hook functions with `--no-verify-jwt`**.
- **Secret format is `v1,whsec_<base64>`**: never plain base64, never `whsec_` alone.
- **`config.toml` uses `env(VAR)` interpolation**: never inline secrets.
- **Return 200 on downstream provider rate limit**: log and alert async to avoid retry storms.
- See also: `integrations/transactional-email` (welcome vs confirmation split, Resend Management API)
- See also: `supabase/webhook-handling` (generic webhook log/dedup pattern; hooks fit this model)
- See also: `supabase/serverless-webhook-reliability` (response-first if total time exceeds 500ms)
- See also: `supabase/edge-function-design` (idempotency, HTTP codes)
- See also: `supabase/edge-function-organization` (file layout)
- See also: `supabase/auth-flow` (where signup, recovery, magic link enter the flow)
- See also: `frontend/transactional-email-templates` (template authoring conventions)
- Code reference (source of truth): `~/.claude/skills/resend/send-email/references/supabase-edge-functions.md`
