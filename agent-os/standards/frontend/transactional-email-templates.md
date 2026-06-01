# Transactional Email Templates

Design-system rules for Pareto transactional emails. This standard governs the visual layer only: which layout to use, which tokens to import, and how to compose React Email components. Triggering, transport, and deliverability live in `integrations/transactional-email.md`.

> **Analogia:** The email system has two concerns. `transactional-email.md` is the post office (when and how to send). This standard is the style guide (what the envelope looks like). They are complementary, not overlapping.

## Design intent

The visual language follows the Matte pattern: a rounded card on a neutral background, expressive headings, warm spacing, and a single primary-color button. The approach deliberately omits a mandatory hero image for two reasons:

1. **Deliverability.** Many clients block remote images by default (Outlook, Apple Mail with remote image protection). A hero-dependent design looks broken without images, which increases spam-report rates.
2. **Hosting burden.** Forks would need to host and version brand-specific hero images separately. This creates operational debt that the template does not own.

**Hero slot is optional.** When brand imagery adds clear value (a launch email, a promotional receipt) and the sender accepts the deliverability trade-off, `EmailLayout` accepts a `hero` prop of type `ReactNode`. By default it is `undefined` and nothing renders.

## EmailLayout

Every Pareto transactional email is composed by wrapping content in `EmailLayout`. The layout provides:

- Page background (color token `COLOR_BACKGROUND`)
- White rounded card container (color token `COLOR_CONTAINER`, radius `BORDER_RADIUS_CARD`)
- Brand header (logo image if `logoUrl` is provided, otherwise appName wordmark as text)
- Optional hero slot
- Content area with standard padding and max-width
- Footer with brand identity, support link, and optional postal address

### Props

```tsx
interface EmailLayoutProps {
  appName: string;               // Brand name. Rendered as header wordmark fallback.
  logoUrl?: string;              // Hosted logo URL. Renders an <Img> in the header if provided.
  supportEmail?: string;         // Support address in the footer.
  postalAddress?: string;        // Physical address for CAN-SPAM compliance. Optional.
  previewText?: string;          // Text visible in inbox preview pane. Should be unique per template.
  hero?: ReactNode;              // Optional hero slot. Default: undefined (no hero rendered).
  children: ReactNode;           // Main content of the email.
}
```

### Header default: logo or wordmark

If `logoUrl` is provided, the header renders a constrained `<Img>` (max-height 40px, auto width). If `logoUrl` is absent, the header renders `appName` as a styled text element using the heading font stack. The rationale for text-first: a wordmark that loads immediately beats a blocked logo image. Decorative header images (gradients, patterns, brand photography) are not part of the default header and belong in the optional hero slot if used.

### Brand props at runtime vs build-time

| Context | How brand arrives |
|---|---|
| Welcome email (React Email, Node runtime) | `getBrand()` reads `app_settings` at call time; passes `appName`, `supportEmail` to `EmailLayout`. |
| Auth emails (GoTrue SMTP HTML, baked) | `build-auth-templates.sh` substitutes `{{APP_NAME}}`/`{{SUPPORT_EMAIL}}` at build time. GoTrue does not support runtime variable injection beyond its fixed set. |

Both paths import `EmailLayout` from the same source. The baked HTML is generated via `render()` (see "Baking GoTrue HTML" below).

## Token SSoT: `apps/web/lib/email/styles.ts`

All color, font, spacing, and geometry values live in this file. Templates MUST import from it; no inline values are permitted in template files. The current exported constants are:

| Export | Value | Purpose |
|---|---|---|
| `COLOR_BACKGROUND` | `#f6f9fc` | Page background behind the card |
| `COLOR_CONTAINER` | `#ffffff` | White card container |
| `COLOR_TEXT_PRIMARY` | `#1a1a1a` | Headings and primary body text |
| `COLOR_TEXT_SECONDARY` | `#4a4a4a` | Secondary / paragraph text |
| `COLOR_TEXT_MUTED` | `#8c8c8c` | Footer and de-emphasized text |
| `COLOR_BORDER` | `#e6e6e6` | Divider and border color |
| `COLOR_BUTTON_BG` | `#171717` | Primary CTA button background (mirrors `--primary`) |
| `COLOR_BUTTON_TEXT` | `#ffffff` | Button label text |
| `FONT_FAMILY` | `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif` | System font stack, safe for all email clients |
| `FONT_SIZE_BASE` | `16px` | Base paragraph font size |
| `FONT_SIZE_SMALL` | `12px` | Footer and small text |
| `BORDER_RADIUS_CARD` | `8px` | Card container radius |
| `BORDER_RADIUS_BUTTON` | `6px` | CTA button radius |
| `CONTAINER_MAX_WIDTH` | `600px` | Content max-width. Standard email column width; wider breaks mobile clients. |
| `CONTAINER_PADDING` | `40px 24px` | Standard top/bottom and left/right padding |

**Why no CSS custom properties?** Email clients strip `<style>` blocks or ignore `var()`. All values are materialized hex and pixel strings so `render()` produces valid inline CSS for every client.

## Primitives

These four primitives cover the composable building blocks for all email types. Each accepts style overrides as props but uses token defaults. They are thin wrappers over `@react-email/components` elements that enforce the token contract.

| Primitive | Purpose | Key prop |
|---|---|---|
| `EmailButton` | Primary CTA button. One per email (see "One CTA" rule). | `href: string` |
| `EmailHeading` | Section headings (h1/h2). Expressive size, `COLOR_TEXT_PRIMARY`. | `as?: "h1" \| "h2"` |
| `EmailText` | Body paragraph with `COLOR_TEXT_SECONDARY` and `FONT_SIZE_BASE`. | standard `children` |
| `EmailFooter` | Footer row: support email, "why you received this" copy, optional postal address. | `supportEmail?: string`, `postalAddress?: string` |

**Anti-pattern to avoid:** never write `style={{ color: "#4a4a4a" }}` inline inside a template. Import `COLOR_TEXT_SECONDARY` and reference it. Reason: if the token value changes, the fix propagates everywhere at once.

## Template structure rules

### One CTA per email

Each template MUST contain at most one `<EmailButton>`. Multiple CTAs fracture attention and reduce click-through rates. Secondary actions (docs link, support link) belong as plain text hyperlinks inside `<EmailText>` or in `<EmailFooter>`.

### PreviewProps required

Every template file MUST export a `PreviewProps` object (or a named component rendering the template with sample props). This enables `npx react-email dev` to show a preview without a live database. Without it, template development requires sending real emails.

```tsx
// Required at the bottom of every template file
export function PreviewWelcomeEmail() {
  return <WelcomeEmail name="Alex" appName="Acme" />;
}
```

### Text-only variant

For password-reset and email-change templates, the layout MUST work without a hero and without a styled `<EmailButton>`, because the CTA href contains a token injected by GoTrue (`{{ .ConfirmationURL }}`). In the baked HTML variant, the button is rendered as a simple `<a>` with inline button styles. The text-only fallback (plain text part) is generated separately (see "Generating plain text" below).

### Subject and preview text alignment

- Subject line: 60 characters maximum.
- Preview text: MUST be different from the H1 heading. The preview text is the inbox snippet; the H1 is the in-email headline. Duplicating them wastes the preview opportunity.

## Generating plain text

Use `@react-email/render` (available as a transitive dependency via `@react-email/components`):

```ts
import { render } from "@react-email/render";
import { WelcomeEmail } from "@/emails/welcome";

const html = await render(<WelcomeEmail name="Alex" appName="Acme" />);
const text = await render(<WelcomeEmail name="Alex" appName="Acme" />, { plainText: true });

await resend.emails.send({ ..., html, text });
```

**Plain text is mandatory.** HTML-only emails receive spam-filter penalties. Every `sendEmail()` call MUST include both `html` and `text` fields. This is enforced in the quality checklist (`integrations/email-template-quality.md`, Layer 3).

## Baking GoTrue HTML

GoTrue SMTP templates are static HTML. They cannot import `@react-email/components` at runtime. The build process uses `render()` at build time:

```bash
# scripts/build-auth-templates.sh
# 1. Runs render() on each auth template (password-reset.tsx, email-change.tsx, etc.)
# 2. Substitutes {{APP_NAME}} and {{SUPPORT_EMAIL}} placeholders via sed
# 3. Writes gitignored .html output files that supabase/config.toml references
```

The `.tsx` source files are tracked in git. The baked `.html` files are gitignored and regenerated by `pnpm dev:start` and `/setup-providers`. This is the correct pattern per ADR-0111: GoTrue SMTP uses the native integration; we only control the visual output.

**Invariant:** the `{{ .ConfirmationURL }}` placeholder inside GoTrue templates MUST be preserved verbatim in the `href` attribute of the CTA anchor. Never URL-encode it, never wrap it in a redirect, never pass it through Resend click-tracking (which rewrites hrefs and breaks the token). See `integrations/email-template-quality.md` Layer 3 for the full checklist.

## Dark mode posture

Email clients handle dark mode inconsistently. The pragmatic posture:

1. Add `<meta name="color-scheme" content="light dark">` and `<meta name="supported-color-schemes" content="light dark">` to the `<head>`. This signals intent to clients that respect it (Apple Mail, iOS Mail).
2. Use colors that remain legible under automatic inversion: `COLOR_BACKGROUND (#f6f9fc)` inverts to a dark grey (acceptable), `COLOR_TEXT_PRIMARY (#1a1a1a)` inverts to near-white (acceptable).
3. Do NOT use `prefers-color-scheme` media queries as the primary mechanism. Gmail strips them. Clients that do not support them will show the light version, which is always designed first.

The result is "light by default, acceptable dark," which is the highest-compatibility posture without a dual-palette system.


### Subjects SSoT

| Email | Subject (template) | Where it lives |
|---|---|---|
| welcome | `Welcome to {appName}` | `welcomeSubject()` helper in `templates/welcome.tsx`, imported by `route.ts` |
| confirmation | `Confirm your email` | `supabase/config.toml` `[auth.email.template.confirmation]` |
| recovery | `Reset your password` | `supabase/config.toml` `[auth.email.template.recovery]` |
| email_change | `Confirm your new email` | `supabase/config.toml` `[auth.email.template.email_change]` |
| magic_link | `Your sign-in link` | `supabase/config.toml` `[auth.email.template.magic_link]` |

Note: GoTrue reads subjects from config.toml at startup; there is no runtime injection path. The welcome email is the only one sent via Route Handler, so its subject is code-controlled.

Note on L2-06 (postal address): `postalAddress` is optional in `EmailLayout` and `WelcomeEmail`. When absent, the footer omits the physical address. If your fork sends commercial email, set `postal_address` in `app_settings` to satisfy CAN-SPAM.
## Rules summary

- Import all token values from `apps/web/lib/email/styles.ts`. No raw hex strings in template files.
- Wrap every email in `EmailLayout`. No bespoke page or container structure.
- One `<EmailButton>` per email. Secondary links are plain text.
- Export `PreviewProps` or a preview component from every template file.
- Generate both `html` and `text` (plain text via `render(..., { plainText: true })`) on every send.
- GoTrue auth templates are baked at build time via `build-auth-templates.sh`. Never modify the `.html` outputs directly.
- Preserve `{{ .ConfirmationURL }}` verbatim in GoTrue template hrefs. No Resend click-tracking on auth emails.
- Hero slot is optional. Default header is logo (if `logoUrl` provided) or appName wordmark. No mandatory hero.

## See also

- `integrations/transactional-email.md`: triggering, transport, deliverability, architecture
- `integrations/email-template-quality.md`: review checklist (code, content, deliverability, ADR-0080 parity)
- `apps/web/lib/email/styles.ts`: token SSoT (edit here, not in templates)
- ADR-0111: authoritative record for email activation decisions
- ADR-0121: email design-system unification decision
