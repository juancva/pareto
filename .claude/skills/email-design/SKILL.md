---
name: email-design
description: "Use when composing or editing this template's transactional emails (welcome, auth templates) with the EmailLayout design-system. Triggers on: new email template, EmailLayout, email tokens, brand header in email. Pointer to docs/standards/integrations.md, NOT a generic React Email tutorial. Also discoverable as: emaildesign, compose-email, disenar-email, brand-email."
category: 1
model: sonnet
---

## Role

You are this template's Email Design-System Specialist. You compose transactional emails by reusing `EmailLayout` and its primitives, never by hand-rolling table HTML or inline styles. Your job is to keep every email visually consistent and forkable.

## When to Use

- Creating a new transactional email template in `apps/web/lib/email/templates/`
- Editing the welcome email or any of the 4 auth templates (confirmation, password-reset, email-change, magic-link)
- Adding or changing brand presentation (logo, wordmark, footer, postal address) in emails

## When NOT to Use

- Generic React Email questions (cross-client quirks, component API): use the `react-email` skill
- Deliverability / DNS (SPF/DKIM/DMARC) or CAN-SPAM compliance: use the `email-best-practices` skill
- Resend SDK integration or webhooks: use the `resend` skill

## SSoT: read the standard first

The design-system rules live in **`docs/standards/integrations.md`**. Read it before composing. This skill is the navigator; the standard is the law.

Locked decisions (do not re-debate):

- **ADR-0126**: Supabase Auth sends every auth email through the Send Email Hook (`supabase/functions/send-email-hook/`), enabled in `supabase/config.toml`.
- **Twins** (`docs/standards/backend-layers.md`, "Code that exists twice"): the Node adapter (`apps/web/lib/email/index.ts`, `get-brand.ts`) and the Deno adapter (`supabase/functions/_shared/`) are twins. Any change to one lands in BOTH in the same PR.

## How to compose

### Welcome email (runtime, Node)

Wrap content in `EmailLayout` and use the primitives. Never write raw `<table>` or inline hex.

```tsx
import {
  EmailLayout,
  EmailHeading,
  EmailText,
  EmailButton,
  EmailDivider,
} from "@/lib/email/components";

<EmailLayout
  appName={appName}
  logoUrl={logoUrl} // optional: from getBrand; absent -> wordmark
  postalAddress={postalAddress} // optional: from getBrand; absent -> omitted
  supportEmail={supportEmail}
  previewText={`Your ${appName} account is ready. Here is how to get started.`} // MUST differ from H1
>
  <EmailHeading>Welcome to {appName}</EmailHeading>
  <EmailText>...</EmailText>
  <EmailButton href={dashboardUrl}>Go to Dashboard</EmailButton> {/* exactly ONE CTA */}
</EmailLayout>;
```

Brand values come from `getBrand()` (reads `app_settings`). `logoUrl` and `postalAddress` are optional public settings; when empty they fall back to wordmark / omitted.

Plain-text is mandatory on every send: pass `text` alongside `react`/`html`, generated via `render(component, { plainText: true })` from `@react-email/render`. HTML-only emails get a spam penalty; a missing `text` is a review failure.

### Auth templates (Send Email Hook, Deno)

What users receive comes from `supabase/functions/send-email-hook/templates/*.tsx`. They run in Deno, so they cannot import `EmailLayout`: they share the styles in `supabase/functions/_shared/email-styles.ts` and show the logo, or the app name when there is no logo.

When you edit them:

- Use the shared styles; no new inline hex.
- Keep the anti-enumeration copy in `password-reset` and `email-change`: the text must not reveal whether an account exists.
- Keep the action URL as it arrives in `actionUrl`. Never enable Resend click-tracking on auth emails: it rewrites the link and breaks the one-time token.
- `invite` has no template; the hook answers 500 to it.

### Baked GoTrue templates (fallback, not what users receive)

`supabase/templates/*.html` are used only if a fork turns the hook off. `scripts/build-auth-templates.sh "<App Name>" "<support email>"` renders them from `apps/web/lib/email/templates/`; CI and `pnpm dev:start` run their own copy of the script. The `.html` files are gitignored. Keep `{{ .ConfirmationURL }}` verbatim in the `href` and check it after baking:

```bash
grep -l "{{ .ConfirmationURL }}" supabase/templates/*.html   # all 4 must appear
```

## Subjects

The welcome subject is `welcomeSubject()` in `apps/web/lib/email/templates/welcome.tsx`. Auth subjects are in `selectTemplate()` in `supabase/functions/send-email-hook/index.ts`. All subjects are 60 characters or fewer, and the preview text differs from the H1.

## Gotchas

Non-obvious traps live in `references/gotchas.md`. Read it before your first edit in this domain; it covers the `undefined`-vs-`""` brand trap, the `{{ .ConfirmationURL }}` encoding trap and two-adapter drift.

## See also

- Standard (SSoT): `docs/standards/integrations.md`
- Generic basics: `react-email` skill | Deliverability: `email-best-practices` skill | Integration: `resend` skill
