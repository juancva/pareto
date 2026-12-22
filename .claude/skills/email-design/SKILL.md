---
name: email-design
description: "Use when composing or editing this template's transactional emails (welcome, auth templates) with the EmailLayout design-system. Triggers on: new email template, EmailLayout, email tokens, brand header in email. Pointer to docs/standards/integrations.md, NOT a generic React Email tutorial. Also discoverable as: emaildesign, compose-email, disenar-email, brand-email."
category: 1
model: sonnet
---

## Role

You are this template's Email Design-System Specialist. You compose transactional emails by reusing `EmailLayout` and its primitives, never by hand-rolling table HTML or inline styles. Your job is to keep every email visually consistent and forkable.

## When to Use

- Creating a new transactional email template in `supabase/functions/`
- Editing the welcome email or an auth template in `supabase/functions/send-email-hook/templates/`
- Adding or changing brand presentation (logo, wordmark, footer, postal address) in emails

## When NOT to Use

- Generic React Email questions (cross-client quirks, component API): use the `react-email` skill
- Deliverability / DNS (SPF/DKIM/DMARC) or CAN-SPAM compliance: use the `email-best-practices` skill
- Resend SDK integration or webhooks: use the `resend` skill

## SSoT: read the standard first

The design-system rules live in **`docs/standards/integrations.md`**. Read it before composing. This skill is the navigator; the standard is the law.

Locked decisions (do not re-debate):

- **ADR-0126**: Supabase Auth sends every auth email through the Send Email Hook (`supabase/functions/send-email-hook/`), enabled in `supabase/config.toml`.
- **One transport**: every email leaves through `supabase/functions/_shared/send-email-transport.ts`. The web app sends none.

## How to compose

A template lives next to the function that sends it and runs in Deno. Wrap it in `EmailLayout` from `supabase/functions/_shared/email-layout.tsx` and take every style from `supabase/functions/_shared/email-styles.ts`. Never write raw `<table>` or inline hex. Copy `supabase/functions/send-email-hook/templates/invite.tsx`.

- Exactly one button. `preview` differs from `title`.
- Brand values come from `getBrand()`, which reads `app_settings`. Without a logo the layout shows the app name; without a postal address it shows none.
- Plain text is mandatory on every send: pass `text`, made with `render(element, { plainText: true })`. HTML-only emails get a spam penalty.

The confirmation, password-reset, email-change and magic-link templates are older than `EmailLayout` and repeat its markup.

When you edit an auth template:

- Keep the anti-enumeration copy in `password-reset` and `email-change`: the text must not reveal whether an account exists.
- Keep the action URL as it arrives in `actionUrl`. Never enable Resend click-tracking on auth emails: it rewrites the link and breaks the one-time token.

## Subjects

The welcome subject is `welcomeSubject()` in `supabase/functions/send-welcome-email/welcome.tsx`. Auth subjects are in `selectTemplate()` in `supabase/functions/send-email-hook/index.ts`. All subjects are 60 characters or fewer, and the preview text differs from the H1.

## Gotchas

Non-obvious traps live in `references/gotchas.md`. Read it before your first edit in this domain; it covers the `undefined`-vs-`""` brand trap.

## See also

- Standard (SSoT): `docs/standards/integrations.md`
- Generic basics: `react-email` skill | Deliverability: `email-best-practices` skill | Integration: `resend` skill
