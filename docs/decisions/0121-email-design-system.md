---
ID: ADR-0121
TITLE: Email design-system unification (EmailLayout, token SSoT, two-destination render)
AI_CONTEXT: Load when working on email templates, the EmailLayout component, apps/web/lib/email/styles.ts, the build-auth-templates.sh script, or any GoTrue SMTP template. Defines why one React Email component tree feeds both the welcome email (Node runtime) and GoTrue auth HTML (baked at build time), and why the hero is an optional slot rather than a required element.
DEPENDENCIES:
  - docs/decisions/0111-email-activation-and-dry-strategy.md
  - docs/decisions/0080-two-adapters-drift.md
  - agent-os/standards/frontend/transactional-email-templates.md
  - agent-os/standards/integrations/email-template-quality.md
  - apps/web/lib/email/styles.ts
TECH: [nextjs, resend, deno, supabase]
---

# 0121. Email design-system unification

**Date:** 2026-05-31
**Status:** Accepted

## Context

After ADR-0111 activated the email system end-to-end (welcome email, GoTrue SMTP auth templates, Resend webhook, Deno adapter), two visual maintenance surfaces existed in parallel:

1. **Welcome email** (`apps/web/emails/welcome.tsx`): React Email JSX component, rendered at Node runtime via `@react-email/render`, sent through the `sendEmail()` seam to Resend.
2. **GoTrue auth templates** (`apps/web/emails/password-reset.tsx`, `email-change.tsx`, and equivalents): JSX source files that are compiled to static HTML by `build-auth-templates.sh`, then uploaded as GoTrue SMTP override templates. These cannot use runtime data; brand strings are substituted at build time via sed.

Both sets of templates had independently maintained inline styles, producing:

- Duplicated color, font, and spacing values across `.tsx` files
- Inconsistent visual decisions (different border radii, slightly different font stacks, different link colors)
- No single file an engineer could edit to change a brand color across all emails
- A broken link in `integrations/transactional-email.md` pointing to `frontend/transactional-email-templates.md`, which did not exist

The existing token file `apps/web/lib/email/styles.ts` was present and correctly documented, but no template imported it.

## Decisions

### 1. One EmailLayout, two render destinations

`EmailLayout` is the single React Email component that provides the card container, brand header, optional hero slot, and footer for all Pareto transactional emails. It is used by:

- The welcome email, rendered at Node runtime inside the Route Handler
- All auth templates (password-reset, email-change, and any future auth type), compiled to baked HTML by `build-auth-templates.sh` at build time via `render()` from `@react-email/render`

Both destinations import and render the same component tree. The difference is WHEN rendering happens (runtime vs build-time), not WHAT is rendered. This collapses the maintenance surface from N independent template files to one layout plus N content templates.

### 2. `apps/web/lib/email/styles.ts` is the token SSoT

All color, font, spacing, and geometry values are exported from this one file. Templates import from it; no raw hex strings or pixel values appear in template source files. When a brand color changes, the change is made once in `styles.ts` and all templates pick it up on the next `build-auth-templates.sh` run (auth templates) or the next deploy (welcome email).

This is the correct pattern for email token management because `var()` CSS custom properties are not supported in email clients. Tokens must be materialized as literal values by the TypeScript import, not resolved at CSS parse time.

### 3. Hero is an optional slot, NOT a required element

`EmailLayout` accepts `hero?: ReactNode` as a prop. By default it is `undefined` and no hero element renders. The default header is a logo image (if `logoUrl` is provided) or a brand wordmark as text.

Two reasons hero is optional rather than required:

**Deliverability:** Remote images are blocked by default in Outlook and in Apple Mail with Mail Privacy Protection enabled. A template that structurally requires a hero image looks broken on a significant portion of real clients, increasing spam-report rates.

**Hosting burden:** Each fork of this template would need to host, version, and serve brand-specific hero images at a stable URL. That operational burden belongs to the fork, not the template. The template should work out of the box without image hosting.

Forks that want a hero for specific email types (launch announcement, receipt with product image) add it via the `hero` prop on a per-template basis.

### 4. Auth emails go through GoTrue SMTP, not Send Email Hook

ADR-0111 decided that auth emails (signup confirmation, password recovery, magic link, email change) use GoTrue SMTP natively, not a custom Send Email Hook. This ADR does not re-open that decision. The consequence for the design system is: auth templates must be baked to static HTML because GoTrue renders them as Go templates, not as React components at runtime.

The baking pipeline (`build-auth-templates.sh`) is the correct implementation: it runs `render()` from `@react-email/render` at build time, substitutes `{{APP_NAME}}` and `{{SUPPORT_EMAIL}}` via sed, and writes gitignored `.html` files that `supabase/config.toml` references. This runs as part of `pnpm dev:start` and `/setup-providers` so a fresh checkout always has current templates.

### 5. ADR-0080 two-adapter parity applies to the `text?` field

As a consequence of creating the plain-text generation standard (both `html` and `text` must be passed to `resend.emails.send()`), the `text?` field must be present in both the Node adapter (`apps/web/lib/email/index.ts`) and the Deno adapter (`supabase/functions/send-email/` or equivalent). A field present in one but missing in the other creates a silent type mismatch when cross-platform code calls the seam. The quality checklist (`integrations/email-template-quality.md` Layer 4) enforces this at review time.

### 6. Two new standards formalize the design and review contracts

Prior to this ADR, the email design system had no formal standards. Two standards are created as direct consequences:

- `frontend/transactional-email-templates.md`: design-system rules (EmailLayout, token SSoT, primitives, dark-mode posture, baking pipeline, plain-text generation). This is the "how to author" standard.
- `integrations/email-template-quality.md`: four-layer review checklist (code/rendering, content/copy, deliverability/security, ADR-0080 adapter parity). This is the "how to review" standard.

`integrations/transactional-email.md` (the existing standard) is extended with two pointer sections to these new files, so the existing entry point still works and cross-references both layers.

## Consequences

**Positive:**

- One file to change for global brand token updates (colors, radii, font).
- GoTrue auth templates and the welcome email share the same visual foundation and are therefore visually consistent without per-template coordination.
- Deliverability is protected by the optional-hero default: no template requires a hosted image to render correctly.
- The broken `frontend/transactional-email-templates.md` link in `transactional-email.md` is resolved by creating the file.
- Every new email template starts from `EmailLayout` with sensible defaults; engineers do not need to rediscover inline CSS patterns.

**Negative:**

- Auth templates require a build step (`build-auth-templates.sh`) before `supabase db reset` or GoTrue will reference stale `.html` files. A fresh checkout without running the build will show the previous baked templates (or none, on a clean fork). This is documented in ADR-0111 and is not a new risk, but it is now the responsibility of the design system as well.

**Neutral:**

- The `@react-email/render` package is already a transitive dependency via `@react-email/components`. No new dependencies are added.
- `password-reset.tsx` and `email-change.tsx` were identified in Fase 0 analysis as safe to repurpose as the auth template sources under `EmailLayout`. This ADR records that intent; the actual refactor is Fase 2 implementation work, not governed by the ADR.

## Alternatives rejected

**Separate design tokens per email type (welcome vs auth).** Rejected because it defeats the purpose of a token SSoT. Different tokens for different emails means two files to update on a brand change, which is exactly the maintenance surface this ADR reduces.

**Hero as required with a "default placeholder" image.** Rejected because a placeholder image requires hosting infrastructure the template does not own, and because blocked images in Outlook would break the layout structurally. Optional-by-default is the safer constraint.

**CSS custom properties for tokens.** Rejected because email clients strip `<style>` blocks. Custom properties are a CSS-level feature that does not survive email rendering. Materialized values from `styles.ts` are the only correct mechanism.

**Moving auth templates to Send Email Hook.** Not evaluated here. ADR-0111 made the GoTrue SMTP decision for deliberate reasons (no custom endpoint, anti-enumeration inherited from Supabase Auth, token handling). This ADR does not re-open it.

## Related

- ADR-0111: email activation, GoTrue SMTP, append-only logging, idempotency (supersedes nothing; this ADR adds the design layer on top)
- ADR-0080: two-adapter drift rule (Node + Deno parity invariant, applies to `text?` field)
- `agent-os/standards/frontend/transactional-email-templates.md`: design-system standard (new, created alongside this ADR)
- `agent-os/standards/integrations/email-template-quality.md`: review checklist (new, created alongside this ADR)
- `apps/web/lib/email/styles.ts`: token SSoT (pre-existing, now formally referenced)
