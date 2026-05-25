---
TITLE: Resend — Email Provider
AI_CONTEXT: Load when configuring Resend, debugging email delivery, or understanding the provider integration. Index of sub-docs.
DEPENDENCIES:
  - ../README.md
  - ../../../../decisions/0110-email-activation-and-dry-strategy.md
TECH:
  - resend
  - supabase
  - nextjs
STATUS: active
---

# Resend

Resend is the email delivery provider for this template. It serves two integration surfaces:

1. **APP emails (Track A):** `sendEmail()` in `apps/web/lib/email/` calls the Resend API directly via the SDK. Used for the welcome email and any future product transactional emails.
2. **AUTH emails (Track B):** Supabase Auth uses Resend SMTP. Email confirmation, password reset, and email-change go through this path without any custom code.

Both surfaces use the same Resend account and domain. They are configured separately: the SDK uses `RESEND_API_KEY`; the SMTP integration is configured in `supabase/config.toml`.

## Sub-docs

| Doc | Content |
|-----|---------|
| [`smtp-config.md`](./smtp-config.md) | Environment matrix (Mailpit local, Resend staging/prod), native integration vs SDK, env vars |
| [`events-model.md`](./events-model.md) | `email_events` table, append-only design, precedence-derived delivery status |
| [`webhook.md`](./webhook.md) | Resend webhook (Track C): Svix verification, endpoint, dedup, `verify_jwt=false` |

## Decision reference

ADR-0110: `docs/decisions/0110-email-activation-and-dry-strategy.md` — transport decisions, why native integrations over Management API, why local dev always uses Mailpit.
