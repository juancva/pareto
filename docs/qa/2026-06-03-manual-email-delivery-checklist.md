# Manual QA: real email delivery (Resend)

**Date:** 2026-06-03
**Scope:** ONLY what automation cannot cover: real-inbox delivery + email rendering in a real client.
**Why so short:** the e2e suite already proves the flow LOGIC (links work, state changes, form unlocks) and is green. Re-testing logic by hand is wasted time. The human-only gap is deliverability and visual rendering in Gmail/Outlook.

## Pre-flight

- Email mode must be **Resend** (real inbox): `pnpm email:status` should say RESEND. If not: `pnpm email:resend`.
- Dev server up: `pnpm dev` (http://localhost:3000).
- Wait ~60s between attempts on the same flow (GoTrue `max_frequency` rate limit).
- Use your real inbox. For the email-change "new address", use a Gmail plus-address (`you+nuevo@gmail.com`) so it lands in the same inbox.

## Checklist (4 items, ~5 min)

- [ ] **Welcome email** — Sign up with your real email. Expect: email arrives (not spam), correct sender display name (`Pareto <...>`), logo renders, link lands on the app.
- [ ] **Password reset** — /forgot-password with your email. Expect: "Reset your password" arrives; clicking the link opens /update-password with the password field visible (NOT "Link expired"); you can set a new password.
- [ ] **Magic link** — Request a magic-link sign-in. Expect: link arrives; clicking it logs you in.
- [ ] **Email change** — Account → change email to `you+nuevo@gmail.com`. Expect: "Confirm your new email" arrives **at the NEW address** (`+nuevo`), not the old one; clicking it applies the change.

## What to look for (rendering)

- Sender shows a display name, not a bare address.
- Brand logo loads (absolute URL, not broken).
- Layout holds in Gmail (mobile + desktop) — react-email renders differ slightly from the Mailpit preview.
- No raw `{{ }}` placeholders or broken links.

## After testing

- Switch back to capture mode before any e2e run: `pnpm email:mailpit`.
- `pnpm test:e2e` will refuse to run in Resend mode (guard), so you cannot forget.

## Already automated (do NOT manually re-test the logic)

`oauth-callback`, `otp-confirm`, `signup`, `redirects`, `error-page`, `api-ai-chat`, `password-recovery`, `email-change` — all green in `pnpm test:e2e` (Mailpit mode).
