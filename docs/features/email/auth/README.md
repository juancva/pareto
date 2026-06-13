---
TITLE: AUTH Emails — Supabase Auth SMTP
AI_CONTEXT: Load when working on email confirmation, password reset, or email-change flows. Documents the Supabase Auth delegation pattern and the branded HTML template build process.
DEPENDENCIES:
  - ../README.md
  - ../transactional/confirmation.md
  - ../../../../infrastructure/email-provider/resend/smtp-config.md
  - ../../../../decisions/0111-email-activation-and-dry-strategy.md
TECH:
  - supabase
  - resend
STATUS: active
---

# AUTH Emails

AUTH emails (email confirmation, password reset, email-change notification) are delivered by Supabase Auth via Resend SMTP. This is email Track B (ADR-0111 Decision 1).

## What is covered here

| Email type | Trigger | React Email source | Baked output |
|------------|---------|--------------------|--------------|
| Email confirmation | `signUp()` call | `apps/web/lib/email/templates/confirmation.tsx` | `supabase/templates/confirmation.html` |
| Password reset | `resetPasswordForEmail()` call | `apps/web/lib/email/templates/password-reset.tsx` | `supabase/templates/recovery.html` |
| Email change | `updateUser({ email })` call | `apps/web/lib/email/templates/email-change.tsx` | `supabase/templates/email_change.html` |
| Magic link | `signInWithOtp()` call | `apps/web/lib/email/templates/magic-link.tsx` | `supabase/templates/magic_link.html` |

## Why Supabase Auth owns these

There is no custom Route Handler for any of these emails. See `docs/features/email/transactional/confirmation.md` for the full rationale. Summary:
- OTP token lifecycle (generation, expiry, replay prevention) is Supabase-managed.
- Anti-enumeration protection is built into Auth flows; reimplementing would risk bypassing it.
- Branded delivery is achieved via SMTP + branded HTML templates with zero server-side code.

## Branded HTML templates

Since ADR-0121, the 4 auth templates are part of the unified React Email design-system. The source of truth is the `.tsx` files in `apps/web/lib/email/templates/` (tracked in git). They share the token SSoT in `apps/web/lib/email/styles.ts` with the welcome email, but do NOT reuse `EmailLayout` (they are baked to static HTML at build time, not rendered at runtime; they show a wordmark header, no logo). Full design-system detail: `docs/features/email/templates/react-email.md`.

Build process (Estrategia A, primary):
```bash
scripts/build-auth-templates.sh "App Name" "support@example.com"
```

This runs `scripts/render-auth-emails.ts` (via `tsx`), which calls `@react-email/render` on each `.tsx` source, passing `{{ .ConfirmationURL }}` as a literal string prop so GoTrue's Go template variable survives verbatim into the baked `.html`. Brand values (`APP_NAME`, `SUPPORT_EMAIL`) are passed as args/env, or read from `get_public_app_settings()` as a fallback. The baked `.html` files are gitignored and referenced by `supabase/config.toml` in the `[auth.email.template.*]` sections.

Estrategia B (fallback, only when `tsx`/deps are unavailable): if the render script cannot run, the script falls back to `sed` substitution from hand-authored `.html.tmpl` source files (also in `supabase/templates/`, with `{{APP_NAME}}`/`{{SUPPORT_EMAIL}}` tokens). The `.tmpl` files are kept in sync with the token values so both strategies produce equivalent output.

At fork time, run the template build after configuring your `app_name` and `support_email` settings. The `/setup-providers` skill (Resend step) does this automatically.

Invariant: `{{ .ConfirmationURL }}` MUST appear verbatim in the CTA href. Never URL-encode it or route it through Resend click-tracking (it would break the one-time token). See `.claude/skills/project-standards/reference/integrations.md` L3-04.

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
- ADR-0111: `docs/decisions/0111-email-activation-and-dry-strategy.md`
