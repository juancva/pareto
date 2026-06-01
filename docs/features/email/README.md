---
TITLE: Email (hub)
AI_CONTEXT: Load FIRST when orienting to any email work in this template. Index of transactional, auth-delegated, and delivery-event flows with implementation status and links to deep docs.
DEPENDENCIES:
  - ../../infrastructure/email-provider/README.md
  - ../../decisions/0111-email-activation-and-dry-strategy.md
TECH:
  - resend
  - nextjs
  - supabase
STATUS: active
---

# Email

Hub doc for the email surface of this template. Covers transactional sends, AUTH-delegated emails, and the Resend delivery event pipeline. Each area has its own deep doc; this file is the entry index.

## Architecture overview

Three tracks, each with a distinct owner:

| Track | Owner | Description |
|-------|-------|-------------|
| A: Transactional APP emails | Next.js Route Handler + `lib/email/` seam | Welcome email (and future product emails). Triggered server-side; brand derived at runtime from `app_settings`. |
| B: AUTH emails | Supabase Auth SMTP (Resend) | Email confirmation, password reset, email-change. Owned by Supabase; custom HTML templates via `supabase/templates/`. No custom Route Handler needed. |
| C: Delivery events (optional) | Resend webhook + `resend-webhook` Edge Function | Svix-verified webhook appends to `email_events`; `get_email_delivery_status()` derives status from that table. Fully optional. |

Decision rationale: `docs/decisions/0111-email-activation-and-dry-strategy.md`.

## User stories

- As an **end user**, I want to receive a welcome email right after sign-up, so I know my account was created and I have a reference for getting started.
- As an **end user**, I want to receive a password-reset email with a secure link, so I can regain access to my account without contacting support.
- As a **fork maintainer**, I want to configure Resend via env vars and the native Supabase SMTP integration, so the email system works out of the box without touching code.
- As a **developer extending this template**, I want to create a new transactional email by adding a React Email component and a send helper, so the workflow is consistent without touching provider config.

## Status at a glance

| Area | Status | Deep doc |
|------|--------|----------|
| Transactional: welcome email | ✅ shipped | [`transactional/welcome.md`](./transactional/welcome.md) |
| Transactional: email confirmation | ✅ shipped (Supabase Auth) | [`transactional/confirmation.md`](./transactional/confirmation.md) |
| AUTH emails (confirmation, password reset) | ✅ shipped (branded templates) | [`auth/README.md`](./auth/README.md) |
| Provider config (Resend SMTP + native integration) | ✅ shipped | [`../../infrastructure/email-provider/README.md`](../../infrastructure/email-provider/README.md) |
| Delivery events (Resend webhook) | ✅ shipped (configurable: off by default for forks that skip delivery tracking) | [`../../infrastructure/email-provider/resend/webhook.md`](../../infrastructure/email-provider/resend/webhook.md) |
| Marketing (campaigns, lists) | scaffold only | [`marketing/`](./marketing/) |
| Unsubscribe flow | scaffold only | [`marketing/unsubscribe.md`](./marketing/unsubscribe.md) |
| React Email design-system (EmailLayout + 6 primitives) | ✅ shipped | [`templates/react-email.md`](./templates/react-email.md) |

## Design-system

All transactional emails (Track A) and the four GoTrue auth HTML templates (Track B) share a unified React Email design-system:

- **Token SSoT:** `apps/web/lib/email/styles.ts` — all color, font, and spacing values. No inline hex or pixel values in any template.
- **Layout:** `EmailLayout` in `apps/web/lib/email/components/` wraps every Track A email. GoTrue templates import the same tokens but use raw `@react-email/components` primitives (they are baked to static HTML and cannot call `getBrand()` at render time).
- **Six primitives:** `EmailLayout`, `EmailButton`, `EmailHeading`, `EmailText`, `EmailFooter`, `EmailDivider`.
- **Deep doc:** [`templates/react-email.md`](./templates/react-email.md)

### Compose and review entry points

| Task | Entry point |
|------|------------|
| Compose a new transactional email | `/email-design` skill |
| Review email templates (design + code) | `/email-review` skill (also wired into `/full-review` and `/full-review-loop` on email paths) |

## Tests

Unit tests shipped: `apps/web/tests/unit/email/send-email.test.ts`, `apps/web/tests/unit/email/get-brand.test.ts`, `packages/utils/__tests__/trigger-welcome-email.test.ts`. Route Handler integration coverage: see `docs/architecture/technical-inventory/test-coverage-matrix.md`.
