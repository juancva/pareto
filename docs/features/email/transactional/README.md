---
TITLE: Transactional Email (Track A)
AI_CONTEXT: Load when implementing or debugging server-side transactional emails. Track A covers Route Handler sends via Resend SDK. Deep docs for each template type are in sub-files.
DEPENDENCIES:
  - ../README.md
  - ./welcome.md
  - ./confirmation.md
  - ../../../../decisions/0111-email-activation-and-dry-strategy.md
TECH:
  - nextjs
  - resend
STATUS: active
---

# Transactional Email (Track A)

Track A covers all transactional emails sent from Next.js Route Handlers via the Resend SDK. This is distinct from Track B (Supabase Auth SMTP) and Track C (delivery webhook). See `docs/features/email/README.md` for the full three-track overview.

## Shipped templates

| Template | File | Deep doc |
|----------|------|----------|
| Welcome | `apps/web/lib/email/templates/welcome.tsx` | [`welcome.md`](./welcome.md) |

Auth emails (confirmation, password reset, email-change, magic link) are Track B, not Track A. See `docs/features/email/auth/README.md`.

## Composition

All Track A templates are composed from the shared React Email design-system:

- Import primitives from `apps/web/lib/email/components/` (barrel export).
- Wrap content in `EmailLayout`. Do not roll a custom HTML wrapper.
- Import token constants from `apps/web/lib/email/styles.ts`. Do not hardcode hex or pixel values.
- See full design-system docs: [`../templates/react-email.md`](../templates/react-email.md).

## Adding a new transactional email

1. Create the template in `apps/web/lib/email/templates/<slug>.tsx`.
2. Export a subject helper `<SlugSubject>(appName: string): string` from the same file.
3. Create or extend a Route Handler in `apps/web/app/api/` that calls `sendEmail()` from `apps/web/lib/email/index.ts`.
4. Pass `logoUrl` and `postalAddress` from `getBrand()` to the template props.
5. Use `/email-design` skill for guided composition, `/email-review` for review.

## Standards

- Design-system standard: `agent-os/standards/frontend/transactional-email-templates.md`
- Review checklist: `agent-os/standards/integrations/email-template-quality.md`
- ADR-0111: `docs/decisions/0111-email-activation-and-dry-strategy.md`
- ADR-0121: `docs/decisions/0121-email-design-system.md`
