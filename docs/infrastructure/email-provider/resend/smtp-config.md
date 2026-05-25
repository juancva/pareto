---
TITLE: Resend SMTP Configuration
AI_CONTEXT: Load when setting up Resend for a new environment, debugging AUTH email delivery, or understanding the Mailpit local dev setup.
DEPENDENCIES:
  - ./README.md
  - ../../../../decisions/0110-email-activation-and-dry-strategy.md
TECH:
  - resend
  - supabase
STATUS: active
---

# Resend SMTP Configuration

## Environment matrix

| Environment | APP emails (Track A) | AUTH emails (Track B) |
|-------------|---------------------|----------------------|
| Local dev | Console log (no `RESEND_API_KEY`) OR Resend if key set | Mailpit at `localhost:54324` (Supabase default) |
| CI | Console log | Mailpit (bundled in Supabase local) |
| Staging | Resend (staging API key, `RESEND_FROM_EMAIL`) | Resend SMTP (staging key) |
| Production | Resend (production API key) | Resend SMTP (production key, Vercel integration) |

⚠️ Never use a production Resend API key locally. Local dev for Track A works without any key (console fallback).

## Track A: SDK integration (APP emails)

`sendEmail()` in `apps/web/lib/email/index.ts` uses the Resend Node SDK.

Required env vars:
- `RESEND_API_KEY` — Resend API key. If absent, `sendEmail()` logs to console and returns a mock response (dev-safe).
- `RESEND_FROM_EMAIL` — Sender address, e.g. `onboarding@mail.yourapp.com`. Must be a verified domain in Resend.

Local dev fallback: when `RESEND_API_KEY` is not set, `sendEmail()` logs the email payload to console and writes to `email_logs` with `status = 'sent'`. The app works without Resend configured.

## Track B: SMTP integration (AUTH emails)

Configured in `supabase/config.toml` under `[auth.email.smtp]`. Supabase Auth uses these settings to deliver email confirmation, password reset, and email-change emails.

```toml
[auth.email.smtp]
enabled = true
host = "smtp.resend.com"
port = 465
user = "resend"
pass = "env(RESEND_SMTP_PASSWORD)"
admin_email = "env(RESEND_FROM_EMAIL)"
sender_name = "env(RESEND_SENDER_NAME)"
```

`RESEND_SMTP_PASSWORD` is the Resend API key (Resend uses the API key as the SMTP password, with `resend` as the username).

Local dev: Supabase CLI intercepts all outbound SMTP and delivers to Mailpit at `http://localhost:54324`. No Resend account needed locally for AUTH emails. TestSprite E2E flows use Mailpit as the primary strategy (ADR-0109).

## Native integration vs Management API

This template uses the native Resend-Supabase integration (set up once in the Supabase dashboard + Resend dashboard) rather than the Resend Management API for domain/SMTP configuration. The `/setup-resend` skill automates the domain verification and native integration wiring. See `docs/integrations/setup-providers.md`.

## Env vars reference

| Var | Used by | Notes |
|-----|---------|-------|
| `RESEND_API_KEY` | Track A SDK, `/setup-resend` | Required for production; optional locally (console fallback) |
| `RESEND_FROM_EMAIL` | Track A sender, Track B `admin_email` | Must match a verified Resend domain |
| `RESEND_SMTP_PASSWORD` | Track B SMTP auth | Same value as `RESEND_API_KEY` |
| `RESEND_SENDER_NAME` | Track B display name | e.g. `"Your App"` |
| `RESEND_WEBHOOK_SECRET` | Track C Svix HMAC | `whsec_` prefixed base64 value from Resend dashboard |
| `ALLOWED_ORIGINS` | CORS on `/api/auth/post-signup-email` | Comma-separated; include mobile app origin in staging/prod |
