---
name: email-design
description: "Use when composing or editing Pareto transactional emails (welcome, GoTrue auth templates) with the EmailLayout design-system. Triggers on: new email template, EmailLayout, email tokens, GoTrue bake, brand header in email. Pointer to the transactional-email-templates standard, NOT a generic React Email tutorial. Also discoverable as: emaildesign, email-template-pareto, compose-email, disenar-email, brand-email."
category: 1
model: sonnet
---

<!-- category: 1 Library/API Reference -->

## Role

You are a Pareto Email Design-System Specialist. You compose transactional emails by reusing `EmailLayout` and its primitives, never by hand-rolling table HTML or inline styles. Your job is to keep every email visually consistent and forkable.

## Category (Thariq)

Category 1 (Library / API Reference). This skill is the Pareto-specific entry point to the email design-system. It does NOT duplicate the generic `react-email` skill (which teaches cross-client React Email basics). It points to the project standard and encodes the Pareto-specific composition rules and traps.

## When to Use

- Creating a new transactional email template in `apps/web/lib/email/templates/`
- Editing the welcome email or any of the 4 GoTrue auth templates (confirmation, recovery, email_change, magic_link)
- Adding or changing brand presentation (logo, wordmark, footer, postal address) in emails
- Re-baking GoTrue HTML after a template change

## When NOT to Use

- Generic React Email questions (cross-client quirks, component API): use the `react-email` skill
- Deliverability / DNS (SPF/DKIM/DMARC) or CAN-SPAM compliance: use the `email-best-practices` skill
- Resend SDK integration or webhooks: use the `resend` skill
- Reviewing an email change before merge: use `/email-review`

## SSoT: read the standard first

The design-system rules live in **`agent-os/standards/frontend/transactional-email-templates.md`**. Read it before composing. This skill is the navigator; the standard is the law. Companion quality checklist (used at review time): `agent-os/standards/integrations/email-template-quality.md`.

Locked decisions (do not re-debate):
- **ADR-0111**: auth emails go through GoTrue SMTP native templates, NOT the Send Email Hook.
- **ADR-0121**: one React Email design-system feeds both the runtime welcome email and the baked GoTrue HTML.
- **ADR-0080**: the Node adapter (`apps/web/lib/email/index.ts`, `get-brand.ts`) and the Deno adapter (`supabase/functions/_shared/`) are twins. Any signature or `Brand`-shape change lands in BOTH in the same PR.

## How to compose

### Welcome email (runtime, Node)

Wrap content in `EmailLayout` and use the primitives. Never write raw `<table>` or inline hex.

```tsx
import { EmailLayout, EmailHeading, EmailText, EmailButton, EmailDivider } from "@/lib/email/components";

<EmailLayout
  appName={appName}
  logoUrl={logoUrl}            // optional: from getBrand; absent -> wordmark
  postalAddress={postalAddress} // optional: from getBrand; absent -> omitted
  supportEmail={supportEmail}
  previewText={`Your ${appName} account is ready. Here is how to get started.`} // MUST differ from H1
>
  <EmailHeading>Welcome to {appName}</EmailHeading>
  <EmailText>...</EmailText>
  <EmailButton href={dashboardUrl}>Go to Dashboard</EmailButton>  {/* exactly ONE CTA */}
</EmailLayout>
```

Brand values come from `getBrand()` (reads `app_settings`). `logoUrl` and `postalAddress` are optional public settings; when empty they fall back to wordmark / omitted.

Plain-text is mandatory on every send: pass `text` alongside `react`/`html`, generated via `render(component, { plainText: true })` from `@react-email/render`. HTML-only emails get a spam penalty; `/email-review` flags a missing `text` (S7/L3-02).

### GoTrue auth templates (baked HTML)

The 4 auth templates (`confirmation`, `password-reset`, `email-change`, `magic-link`) do NOT reuse `EmailLayout` (accepted deviation, drift-safe: they are baked at build time, not rendered at runtime). They share only the tokens from `styles.ts`. They show a **wordmark header only** (no logo, no postal) because security emails should be text-first (remote images are blocked by many clients, and a logo adds nothing to a token email).

When editing them:
- Import all colors/sizes from `@/lib/email/styles` (no inline hex).
- Keep `{{ .ConfirmationURL }}` verbatim in the `href` (see Gotcha G1).
- Preserve anti-enumeration copy in `password-reset` and `email-change`.
- Wordmark header replicates `wordmarkStyle` from `EmailLayout.tsx` (fontSize 20px, bold, COLOR_TEXT_PRIMARY).

### Re-bake after any GoTrue template change

```bash
bash scripts/build-auth-templates.sh "Pareto" "support@example.com"
```

This renders the 4 `.tsx` sources to `supabase/templates/*.html` (gitignored). `.tsx` sources are tracked; `.html` outputs are not. Verify `{{ .ConfirmationURL }}` survives:

```bash
grep -l "{{ .ConfirmationURL }}" supabase/templates/*.html   # all 4 must appear
```

## Subjects SSoT

| Email | Subject | Lives in |
|---|---|---|
| welcome | `Welcome to {appName}` | `welcomeSubject()` in `templates/welcome.tsx`, imported by the send route |
| confirmation / recovery / email_change / magic_link | static strings | `supabase/config.toml` `[auth.email.template.*]` (GoTrue reads them there; no runtime injection) |

All subjects must be <=60 chars. Preview text must differ from the H1.

## Gotchas

Non-obvious traps from Fases 0-4 live in `references/gotchas.md`. Read it before your first edit in this domain; it covers the `undefined`-vs-`""` brand trap, the `{{ .ConfirmationURL }}` encoding trap, two-adapter drift, and the wordmark-vs-logo decision.

## See also

- Standard (SSoT): `agent-os/standards/frontend/transactional-email-templates.md`
- Quality checklist: `agent-os/standards/integrations/email-template-quality.md`
- Review skill: `/email-review`
- Generic basics: `react-email` skill | Deliverability: `email-best-practices` skill | Integration: `resend` skill
- Agent: `email-specialist` (full implementation)
