# Email Template Quality Checklist

Review checklist for transactional email templates. This is the enforcement surface for `/email-review` and pre-merge review of any email template change. Organized in four layers: code and rendering, content and copy, deliverability and security, and ADR-0080 adapter parity.

The design-system layer (what `EmailLayout` exports, which tokens to use, how to compose primitives) lives in `frontend/transactional-email-templates.md`. This standard is the quality gate applied AFTER authoring.

---

## Layer 1: Code and rendering

These checks ensure the email renders correctly across the major client families (Gmail, Outlook, Apple Mail, iOS Mail, Yahoo Mail).

| # | Check | Why |
|---|---|---|
| L1-01 | All styles are inline CSS (no `<style>` block, no `className`, no stylesheet link) | Email clients strip external stylesheets and `<style>` blocks at parse time. Only `style=""` attributes survive. |
| L1-02 | No CSS custom properties (`var(--*)`) in the emitted HTML | `var()` is CSS-level syntax; it is silently dropped in virtually all email clients. Token values must be materialized by `render()` from `styles.ts`. |
| L1-03 | No `prefers-color-scheme` media query as primary dark mode mechanism | Gmail (which handles 45%+ of opens) strips media queries entirely. Light-first with inversion-tolerant tokens is the correct posture. |
| L1-04 | No `display: flex` or CSS Grid in the final HTML | Outlook (Win32) renders via Word's HTML engine, which does not understand flexbox or grid. Use table-based layout for structural elements. React Email's `<Row>` and `<Column>` components emit correct table markup. |
| L1-05 | `border-radius` applied via inline `style` on the `td` or `table` element, NOT via a CSS class | Outlook ignores `border-radius` entirely; other clients need it inline. Documented in token: `BORDER_RADIUS_CARD`, `BORDER_RADIUS_BUTTON`. |
| L1-06 | `max-width: 600px` on the container | Wider layouts break in mobile clients (especially Gmail on Android). `CONTAINER_MAX_WIDTH` enforces this. |
| L1-07 | Font family is a system sans-serif stack, not a web font | Web font loading (`@font-face`, Google Fonts) is not supported in most email clients. Custom fonts silently fall back with unpredictable results. `FONT_FAMILY` in `styles.ts` is the correct stack. |
| L1-08 | Outlook conditional comments present if rounded buttons are used | Outlook Win32 requires VML (`v:roundrect`) to render a rounded button. React Email's `<Button>` component handles this automatically. Do not replace it with a raw `<a>` styled as a button. |
| L1-09 | No client-side JavaScript or event handlers | Email clients strip script tags. Any JS is not only non-functional but may trigger spam filters. |
| L1-10 | All images have explicit `width` and `height` attributes and `alt` text | Missing dimensions cause layout reflow when images load (or fail to load). `alt` is required for accessibility and for clients that block images by default. |
| L1-11 | Template exports a `PreviewProps` component or equivalent | Required for `npx react-email dev` preview. Without it, the template cannot be iterated without sending real mail (see `frontend/transactional-email-templates.md`). |

---

## Layer 2: Content and copy

These checks ensure the email communicates effectively without confusing or alarming the recipient.

| # | Check | Why |
|---|---|---|
| L2-01 | Subject line is 60 characters or fewer | Most inbox preview panes truncate after 60 characters. Longer subjects lose their ending in the most common client contexts. |
| L2-02 | Preview text is present and differs from the H1 heading | The preview text (inbox snippet) is a second chance to earn an open. Duplicating the H1 wastes it. |
| L2-03 | At most one primary CTA button per email | Multiple CTAs split the reader's attention. One action per email is the conversion-rate-optimization standard. |
| L2-04 | Copy is written in active voice with 1-3 paragraphs | Passive voice and long blocks increase read-abandonment. Transactional emails are not support docs. |
| L2-05 | Footer includes: brand name, support email or link, and "why you received this" sentence | CAN-SPAM and GDPR both require a clear identity statement and context for why the recipient is receiving the email. Transactional email satisfies opt-out with "if you did not take this action, you can ignore this email." |
| L2-06 | Postal address is present OR documented as omitted for a specific reason | CAN-SPAM (US) requires a physical mailing address for commercial email. `EmailLayout` accepts `postalAddress` as an optional prop. If omitted, the decision must be documented. |
| L2-07 | Email-change and password-reset copy does NOT confirm whether the email address exists | Anti-enumeration: "If an account is associated with this address, you will receive a reset link" is correct. "Your account was not found" is incorrect and leaks registration state. |
| L2-08 | The email reads correctly without images loaded | The primary message, CTA text, and important information must be available in alt text and copy, not only in images. |

---

## Layer 3: Deliverability and security

These checks prevent the email from landing in spam or enabling a security vulnerability.

| # | Check | Why |
|---|---|---|
| L3-01 | Sending domain has valid SPF, DKIM, and DMARC records | Without all three, emails from the domain will be rejected or junked by major providers. This is a prerequisite for ANY email to deliver. See `integrations/transactional-email.md` DNS section. |
| L3-02 | Email includes a plain-text `text` part alongside the HTML part | HTML-only emails are a strong spam signal. `render(..., { plainText: true })` from `@react-email/render` generates it. Both `html` and `text` MUST be passed to `resend.emails.send()`. |
| L3-03 | Resend click-tracking is DISABLED on auth emails (password-reset, email-change, magic-link, confirmation) | Resend's click-tracking rewrites `href` values via a redirect. GoTrue's `{{ .ConfirmationURL }}` is a one-time token in the href. If it is rewritten, the token is inaccessible after the redirect, breaking the auth flow. |
| L3-04 | `{{ .ConfirmationURL }}` from GoTrue is preserved verbatim in the `href` attribute | Wrapping, encoding, or proxying the URL destroys the token. This is an absolute invariant for all auth email templates. |
| L3-05 | No tracking pixels or open-tracking images in auth emails | Tracking pixels make an outbound HTTP request when the email is opened. For auth emails (which contain sensitive tokens), this is a privacy risk and may trigger security-aware email clients to block or strip the token href. |
| L3-06 | Webhook-signature verification is in place for any inbound Resend webhook (delivery status, complaints) | Without signature verification, anyone with the webhook URL can spoof delivery events. The Resend webhook Edge Function uses StandardWebhooks v1 HMAC verification. See ADR-0111. |
| L3-07 | CAN-SPAM and GDPR compliance path documented | Transactional email satisfies opt-out with a contextual "if you did not take this action, ignore this email." No unsubscribe link is required for strictly transactional emails (receipts, security alerts). Marketing emails require a one-click unsubscribe. Never mix. |

---

## Layer 4: ADR-0080 two-adapter parity

These checks enforce the two-adapter drift rule. Any change to email-sending semantics must land in BOTH the Node adapter (`apps/web/lib/email/index.ts`) and the Deno adapter (`supabase/functions/send-email/index.ts` or equivalent) in the SAME PR.

| # | Check | Why |
|---|---|---|
| L4-01 | Any new field added to the `SendEmailParams` interface lands in both Node and Deno adapters | The two adapters are the seam between Next.js (web) and Supabase Edge Functions (cross-platform). A field present in one but not the other creates a silent type mismatch at call sites on the other platform. |
| L4-02 | The `text?` field (plain-text part) is present in both adapter signatures | As of ADR-0121, both adapters MUST accept and forward a `text` field. Verify this is not missing in the Deno adapter if it was recently added to the Node adapter (or vice versa). |
| L4-03 | Template changes that affect the HTML structure or token values are reflected in the baked GoTrue HTML | Auth templates are baked from `.tsx` sources. After any template change, `build-auth-templates.sh` must be re-run and the output verified. The `.html` files are gitignored; the build step happens in `pnpm dev:start` and `/setup-providers`. |
| L4-04 | No new template-specific logic is added to one adapter only | Business rules (idempotency, rate-limiting, brand reading) live in one canonical location; the adapters call into it. If a rule is added to the Node adapter inline, it must also be present in the Deno adapter or extracted to a shared location. |

---

## How to use this checklist

**During authoring:** use Layer 1 and Layer 2 as a self-review before opening a PR.

**During code review (`/email-review` or manual):** run all four layers against the diff. Flag each failing check with the layer and check number (e.g., `L3-03: Resend click-tracking must be disabled for this auth email`).

**Severity guidance:**
- Layer 1 failures: `should-fix` (rendering bugs may not affect all clients in CI but will in production)
- Layer 2 failures: `should-fix` (content quality; blocking if L2-07 anti-enumeration)
- Layer 3 failures: `critical` for L3-01, L3-03, L3-04, L3-06; `should-fix` for L3-02, L3-05, L3-07
- Layer 4 failures: `critical` (adapter drift has historically caused silent cross-platform breakage; ADR-0080)

## See also

- `frontend/transactional-email-templates.md`: design system, token SSoT, EmailLayout, primitives
- `integrations/transactional-email.md`: triggering, transport, provider setup, anti-patterns
- ADR-0080: two-adapter drift rule (Node + Deno parity invariant)
- ADR-0111: email activation, GoTrue SMTP, append-only logging, idempotency
- ADR-0121: email design-system unification decision
