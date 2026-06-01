# Implementation Notes: email-design-system

Plan: agent-os/specs/email-design-system/
Started: 2026-06-01

## Design decisions

### 14:00 - Brand type asymmetry: logoUrl/postalAddress return undefined, not ""
logoUrl and postalAddress return `undefined` (never `""`) when absent or empty. This
differs intentionally from supportEmail which returns `""`. Reason: EmailLayout renders
`<Img src="">` (a broken image request) if passed an empty string; undefined causes the
logo branch to be skipped entirely. supportEmail returning "" is historical and stable
across many call sites -- changing it would be a larger breaking change.

### 14:05 - Wordmark header in GoTrue templates replicates wordmarkStyle from EmailLayout
GoTrue templates do not reuse EmailLayout (confirmed deviation from Fases 0-3; drift-safe
because GoTrue HTML is baked at build time, not rendered at runtime). To keep visual
consistency, the wordmark header in each GoTrue template copies the same inline style as
wordmarkStyle in EmailLayout: fontSize 20px, fontWeight bold, COLOR_TEXT_PRIMARY, margin
0 0 24px. This is intentional duplication (2 files, single pattern) rather than shared
abstraction to preserve GoTrue's build-time rendering independence.

### 14:10 - welcomeSubject() extracted to welcome.tsx, imported by route.ts
Subject string `Welcome to ${appName}` was previously duplicated in route.ts and implicit
in the email copy. Extracted as `welcomeSubject(appName: string): string` exported from
templates/welcome.tsx. Route.ts imports it to keep the subject co-located with the
template. Confirmed <= 60 chars: "Welcome to Pareto" = 17 chars.

### 14:15 - L2-06 postal address: optional, CAN-SPAM documented in standard
postalAddress is optional in both EmailLayout and WelcomeEmail. When absent, the footer
omits the physical address. GoTrue templates do not receive postalAddress (wordmark only,
no logo or postal). Decision documented in transactional-email-templates.md Subjects SSoT
section. Fork owners who send commercial email must set postal_address in app_settings.

## Deviations

### 14:20 - seed.sql uses ON CONFLICT DO UPDATE for existing rows, ON CONFLICT DO NOTHING for new
The existing app_settings INSERT uses ON CONFLICT DO UPDATE SET value = EXCLUDED.value.
The two new rows (logo_url, postal_address) are added to the same VALUES block, so they
inherit the same conflict behavior. This means running `supabase db reset` on an existing
db will overwrite logo_url and postal_address to empty string. This is correct for a
template boilerplate where seed data should be idempotent.

## Open questions

(none at this time)
