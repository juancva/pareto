---
TITLE: React Email Design-System
AI_CONTEXT: Load when implementing or debugging transactional email templates, the EmailLayout component, the GoTrue HTML bake process, or token values in apps/web/lib/email/styles.ts.
DEPENDENCIES:
  - ../README.md
  - ../auth/README.md
  - ../../../decisions/0121-email-design-system.md
  - ../../../decisions/0080-two-adapters-pattern.md
  - ../../../decisions/0111-email-activation-and-dry-strategy.md
TECH:
  - nextjs
  - resend
  - supabase
STATUS: active
---

# React Email Design-System

All transactional emails in this template are composed from one shared design-system. A single token file drives colors, fonts, and spacing. One layout component wraps every email. The same token file is also imported by the four GoTrue auth HTML templates baked at deploy time.

Decision rationale: `docs/decisions/0121-email-design-system.md`.

## Token SSoT: `apps/web/lib/email/styles.ts`

All color, typography, spacing, and sizing constants live here. No template file contains inline hex or pixel values: every value is imported from this file.

| Constant | Purpose |
|----------|---------|
| `COLOR_BACKGROUND` | Page background behind the card (`#f6f9fc`) |
| `COLOR_CONTAINER` | White card container (`#ffffff`) |
| `COLOR_TEXT_PRIMARY` | Primary heading and body text (`#1a1a1a`) |
| `COLOR_TEXT_SECONDARY` | Secondary paragraph text (`#4a4a4a`) |
| `COLOR_TEXT_MUTED` | Footer and muted text (`#8c8c8c`) |
| `COLOR_BORDER` | Divider and border color (`#e6e6e6`) |
| `COLOR_BUTTON_BG` | Primary button background, matches `--primary` (`#171717`) |
| `COLOR_BUTTON_TEXT` | Button text color (`#ffffff`) |
| `FONT_FAMILY` | System font stack safe for email clients |
| `FONT_SIZE_BASE` | Base paragraph size (`16px`) |
| `FONT_SIZE_SMALL` | Footer / small text (`12px`) |
| `BORDER_RADIUS_CARD` | Card container radius (`8px`) |
| `BORDER_RADIUS_BUTTON` | Button radius (`6px`) |
| `CONTAINER_MAX_WIDTH` | Max email width for readability (`600px`) |
| `CONTAINER_PADDING` | Standard container padding (`40px 24px`) |

## Primitives: `apps/web/lib/email/components/`

Six components exported from `apps/web/lib/email/components/index.ts`. Import from the barrel, not from individual files.

| Component | Props | Purpose |
|-----------|-------|---------|
| `EmailLayout` | `appName`, `logoUrl?`, `supportEmail?`, `postalAddress?`, `previewText?`, `hero?`, `children` | Single structural wrapper. Renders header (logo or wordmark fallback), optional hero slot, children, and footer. Use for every Pareto transactional email. |
| `EmailButton` | `href`, `children` | Primary CTA button. Styled via `COLOR_BUTTON_BG` / `COLOR_BUTTON_TEXT`. |
| `EmailHeading` | `children` | H1-level email heading. |
| `EmailText` | `children`, `muted?` | Body paragraph. `muted` renders in `COLOR_TEXT_MUTED`. |
| `EmailFooter` | `children` | Footer content block below the layout footer. |
| `EmailDivider` | none | Horizontal rule using `COLOR_BORDER`. |

## Logo vs wordmark header

`EmailLayout` accepts an optional `logoUrl` prop. When a URL is provided, it renders a max-height 40px `<Img>`. When absent, it renders the `appName` string as a bold wordmark. Both branches are accessible: the image carries `alt={appName}`.

`getBrand()` returns `logoUrl?: string` (never `""`) so the layout never renders a broken `<Img src="">` when no logo has been configured. Ditto for `postalAddress?: string`.

## Dark-mode posture

`EmailLayout` inserts `<meta name="color-scheme" content="light dark">` in `<Head>`. This declares support for both schemes without forcing one; token values from `styles.ts` remain legible under automatic inversion in dark-mode email clients.

## Runtime emails (Track A)

`apps/web/lib/email/templates/welcome.tsx` is a runtime React Email component. It is rendered at request time by the Node adapter (`apps/web/lib/email/index.ts`). The component:

- Imports all six primitives from the components barrel.
- Exports `welcomeSubject(appName: string): string` as a named helper so `route.ts` can import the subject without duplicating the string.
- Accepts `logoUrl?` and `postalAddress?` props that are passed through to `EmailLayout`.

## GoTrue baked templates (Track B)

Four GoTrue auth templates have React Email sources in `apps/web/lib/email/templates/`:

| React source | Baked output | GoTrue config key |
|---|---|---|
| `confirmation.tsx` | `supabase/templates/confirmation.html` | `[auth.email.template.confirmation]` |
| `password-reset.tsx` (maps to `recovery`) | `supabase/templates/recovery.html` | `[auth.email.template.recovery]` |
| `email-change.tsx` | `supabase/templates/email_change.html` | `[auth.email.template.email_change]` |
| `magic-link.tsx` | `supabase/templates/magic_link.html` | `[auth.email.template.magic_link]` |

These templates import tokens from `styles.ts` but do NOT use `EmailLayout`. They use the raw `@react-email/components` primitives directly, share the token constants, and render a wordmark header (no logo slot). Rationale: GoTrue templates are baked to static HTML at deploy time; they cannot call `getBrand()` at render time.

`{{ .ConfirmationURL }}` (and similar Go template variables) are passed as props and preserved verbatim in the baked `href`. The render pipeline does not URL-encode them.

## Bake flow

```
scripts/build-auth-templates.sh
  -> scripts/render-auth-emails.ts (Estrategia A, primary)
     -> tsx renders each GoTrue template TSX to HTML
     -> baked .html files written to supabase/templates/
  -> fallback: sed-based substitution on .html.tmpl files (Estrategia B, if tsx absent)
```

Baked `.html` files are gitignored. Tracked sources are the `.tsx` files in `apps/web/lib/email/templates/`.

The build script runs automatically during `/setup-providers` (Resend step). Fork maintainers must run it after setting `app_name` and `support_email` in Admin Settings.

## Subjects SSoT

| Email | Subject source |
|-------|---------------|
| Welcome | `welcomeSubject(appName)` in `apps/web/lib/email/templates/welcome.tsx` |
| Confirmation | `supabase/config.toml` `[auth.email.template.confirmation].subject` |
| Password reset | `supabase/config.toml` `[auth.email.template.recovery].subject` |
| Email change | `supabase/config.toml` `[auth.email.template.email_change].subject` |
| Magic link | `supabase/config.toml` `[auth.email.template.magic_link].subject` |

## Standards and ADRs

- Design-system: `agent-os/standards/frontend/transactional-email-templates.md`
- Review checklist: `agent-os/standards/integrations/email-template-quality.md` (L1-L4)
- ADR-0121 (design-system unification): `docs/decisions/0121-email-design-system.md`
- ADR-0111 (three-track architecture): `docs/decisions/0111-email-activation-and-dry-strategy.md`
- ADR-0080 (two-adapters Node/Deno parity): `docs/decisions/0080-two-adapters-pattern.md`

## Related

- Compose entry point: `/email-design` skill
- Review entry point: `/email-review` skill (wired into `/full-review` and `/full-review-loop` on email paths)
- `getBrand()` details: `docs/architecture/technical-inventory/utilities.md` (Email Utilities section)
- Full Track A flow: `docs/features/email/transactional/welcome.md`
- Full Track B flow: `docs/features/email/auth/README.md`
