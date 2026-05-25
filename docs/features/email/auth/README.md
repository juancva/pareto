---
TITLE: AUTH Emails — Supabase Auth SMTP
AI_CONTEXT: Load when working on email confirmation, password reset, or email-change flows. Documents the Supabase Auth delegation pattern and the branded HTML template build process.
DEPENDENCIES:
  - ../README.md
  - ../transactional/confirmation.md
  - ../../../../infrastructure/email-provider/resend/smtp-config.md
  - ../../../../decisions/0110-email-activation-and-dry-strategy.md
TECH:
  - supabase
  - resend
STATUS: active
---

# AUTH Emails

AUTH emails (email confirmation, password reset, email-change notification) are delivered by Supabase Auth via Resend SMTP. This is email Track B (ADR-0110 Decision 1).

## What is covered here

| Email type | Trigger | Template |
|------------|---------|----------|
| Email confirmation | `signUp()` call | `supabase/templates/confirmation.html.tmpl` |
| Password reset | `resetPasswordForEmail()` call | `supabase/templates/recovery.html.tmpl` |
| Email change | `updateUser({ email })` call | `supabase/templates/email-change.html.tmpl` |

## Why Supabase Auth owns these

There is no custom Route Handler for any of these emails. See `docs/features/email/transactional/confirmation.md` for the full rationale. Summary:
- OTP token lifecycle (generation, expiry, replay prevention) is Supabase-managed.
- Anti-enumeration protection is built into Auth flows; reimplementing would risk bypassing it.
- Branded delivery is achieved via SMTP + branded HTML templates with zero server-side code.

## Branded HTML templates

Templates live in `supabase/templates/` with a `.html.tmpl` extension. They are tracked in git and contain `{{APP_NAME}}` and `{{SUPPORT_EMAIL}}` placeholder tokens.

Build process:
```bash
scripts/build-auth-templates.sh
```

This script calls `get_public_app_settings()` via the Supabase management API to read `app_name` and `support_email`, then runs `sed` to substitute the tokens into `.html` output files (gitignored). The built `.html` files are referenced by `supabase/config.toml` in the `[auth.email]` section.

At fork time, run the template build after configuring your `app_name` and `support_email` settings. The `/setup-providers` skill (Resend step) does this automatically.

## SMTP config

Supabase Auth SMTP is configured in `supabase/config.toml` under `[auth.email.smtp]`:
- Host: `smtp.resend.com` port `465` (TLS)
- Credentials: `RESEND_SMTP_USERNAME` + `RESEND_SMTP_PASSWORD` (Resend API key as password)

Local dev: Mailpit at port `54324` (default Supabase local dev email intercept). AUTH emails land in Mailpit automatically — no Resend account needed locally. See `docs/infrastructure/email-provider/resend/smtp-config.md` for the full environment matrix.

## Delivery tracking

AUTH emails are sent by Supabase, so they do not go through `log_email()` or the Node `sendEmail()` seam. Delivery events for AUTH emails appear in Resend's dashboard if the native Resend-Supabase integration is active. They are NOT tracked in `email_logs` or `email_events`.

## Related

- Resend SMTP config: [`../../../../infrastructure/email-provider/resend/smtp-config.md`](../../../../infrastructure/email-provider/resend/smtp-config.md)
- Confirmation flow detail: [`../transactional/confirmation.md`](../transactional/confirmation.md)
- `/confirm` route handler: `docs/architecture/technical-inventory/routes.md`
- ADR-0110: `docs/decisions/0110-email-activation-and-dry-strategy.md`
