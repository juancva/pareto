---
ID: ADR-0126
TITLE: Send Email Hook migration — GoTrue auth emails rendered and routed via Deno Edge Function
AI_CONTEXT: Load when working on GoTrue auth email templates, the send-email-hook Edge Function, LOCAL_EMAIL_CAPTURE routing, or when asked why auth emails use Deno templates instead of the baked build-auth-templates.sh pipeline. Covers the full architecture, URL reconstruction table, production rollout steps, and gotchas that would otherwise cause hours of debugging.
DEPENDENCIES:
  - docs/decisions/0110-email-link-auth-flow.md
  - docs/decisions/0111-email-activation-and-dry-strategy.md
  - docs/decisions/0121-email-design-system.md
  - docs/decisions/0109-email-link-e2e-testing-strategy.md
  - docs/decisions/0080-two-adapters-drift.md
  - supabase/functions/send-email-hook/index.ts
  - supabase/functions/_shared/send-email-transport.ts
  - supabase/functions/_shared/get-brand.ts
  - supabase/config.toml
TECH: [supabase, deno, resend, nextjs]
---

# 0126. Send Email Hook migration

**Date:** 2026-06-02
**Status:** accepted

## Context and Problem Statement

Before this ADR, GoTrue auth emails (signup confirmation, password recovery, magic link, email change, reauthentication) were routed via two independent paths:

1. **GoTrue SMTP baked templates**: `build-auth-templates.sh` compiled React Email JSX to static HTML at build time, substituting brand strings via `sed`. These templates lacked dynamic sender name, had no runtime logo resolution, and were invisible to the same `LOCAL_EMAIL_CAPTURE` switch used by the welcome email.

2. **Welcome email (app-side)**: sent via `apps/web/lib/email/index.ts` through Resend SDK, with dynamic brand from `getBrand()` and support for the Mailpit-vs-Resend `LOCAL_EMAIL_CAPTURE` switch.

This asymmetry caused five user-facing bugs:
- **Bug 1**: Auth email buttons pointed to `:54321` (GoTrue origin), not `:3000` (the Next.js app), because `email_data.site_url` reflects the auth API origin, not the app.
- **Bug 2**: GoTrue emails always went to Mailpit in local dev with no opt-out; human developers could not receive real auth emails locally.
- **Bug 3**: No clear mechanism to route ALL emails (GoTrue + welcome) to Mailpit for AI-driven automated tests.
- **Bug 4**: Sender name was a raw address with no display name; logo was absent from all auth emails.
- **Bug 5**: Minor auth UI styling inconsistencies (separate A-phase fix; not governed by this ADR).

The Supabase Send Email Hook (GA 2026) provides a GoTrue extension point that intercepts every auth email before delivery, allowing a Deno Edge Function to own rendering and routing.

## Decision

Implement the `send-email-hook` Deno Edge Function. When enabled, it intercepts ALL GoTrue auth emails and handles: Standard Webhooks signature verification, payload validation, URL reconstruction, React Email rendering, and routing (Mailpit or Resend) via `LOCAL_EMAIL_CAPTURE`.

### Architecture overview

```
GoTrue triggers email
        |
        v
send-email-hook Edge Function
        |
        +-- 1. Verify Standard Webhooks HMAC-SHA256 signature (fail closed: 401)
        +-- 2. Body-cap (32 KB) + parse + shape-validate
        +-- 3. Idempotency: dedup on token_hash + action (in-memory Map, 5-min TTL)
        +-- 4. Build /confirm URL (pure fn, throws on empty token_hash -> 5xx)
        +-- 5. getBrand() -> appName, logoUrl (relative -> absolute via NEXT_PUBLIC_SITE_URL)
        +-- 6. Select React Email template by email_action_type
        +-- 7. render() -> HTML + plain text
        +-- 8. sendViaTransport() -> LOCAL_EMAIL_CAPTURE=true ? Mailpit : Resend
        +-- 9. 200 on success; 5xx on any failure (GoTrue retries; never silent)
```

### URL reconstruction per email type

All action URLs target the web app's `/confirm` route (the `verifyOtp` gateway). The base URL MUST be `NEXT_PUBLIC_SITE_URL` (the Next.js app origin), NOT `email_data.site_url` (which GoTrue populates with its own auth API origin, e.g. `127.0.0.1:54321`).

| `email_action_type` | `/confirm` type param | Post-confirm destination |
|---|---|---|
| `signup` | `signup` | `next` param (default `/portal/dashboard`) + forwarded `welcome`/`consent` from `redirect_to` |
| `recovery` | `recovery` | `/update-password` (confirm route default for recovery) |
| `magiclink` | `magiclink` | dashboard |
| `email_change` | `email_change` | `/confirm` (redirects to account settings) |
| `reauthentication` | `magiclink` | dashboard (see note below) |
| `invite` | `invite` | Not yet templated; function returns 500 for unknown types |

**Reauthentication mapping:** `/confirm` VALID_OTP_TYPES does not include `reauthentication`. Mapping to `magiclink` produces a working sign-in link (the intended UX) rather than a broken URL. Alternative rejected: adding `reauthentication` to `/confirm`'s VALID_OTP_TYPES (out of scope; different surface).

### Authentication: Standard Webhooks signature only

`verify_jwt = false` in `[functions.send-email-hook]`. The Standard Webhooks HMAC-SHA256 signature (headers `webhook-id`, `webhook-timestamp`, `webhook-signature`) is the sole auth mechanism. Signature computation: `"${id}.${timestamp}.${rawBody}"` hashed with the secret (from `SEND_EMAIL_HOOK_SECRET` with `v1,whsec_` prefix stripped). A ±5 minute timestamp window prevents replay attacks.

### Transport routing: LOCAL_EMAIL_CAPTURE switch

```
LOCAL_EMAIL_CAPTURE=true  ->  rawSmtpSend() over Deno.connect to Mailpit (host.docker.internal:54325)
LOCAL_EMAIL_CAPTURE unset ->  sendViaResend() via _shared/email.ts (no logic duplicated)
```

The same env var controls both the hook (GoTrue path) and the welcome email (Node app path), so all email in the system can be captured at once by toggling one variable. This is the AI/human routing switch the plan originally designed.

**Mailpit transport implementation:** Standard Deno SMTP libraries (`denomailer`, `x/smtp`) refuse to send over a no-TLS socket. Mailpit dev SMTP is plaintext with no AUTH. The solution is `rawSmtpSend()`: a minimal SMTP conversation over `Deno.connect` that speaks the protocol directly (EHLO, MAIL FROM, RCPT TO, DATA, QUIT) with RFC 5321 dot-stuffing. Local only; production edge runtimes restrict outbound TCP to prevent abuse.

**macOS vs Linux host resolution:** Edge functions run inside Docker. On macOS, `host.docker.internal` resolves to the host machine where Mailpit runs. On Linux, use `172.17.0.1` (default Docker bridge gateway) or override with `MAILPIT_HOST` env var.

### Environment variable sourcing (critical gotcha)

The Supabase bundled edge runtime injects function env from the **SHELL at `supabase start` time**, NOT from `supabase/functions/.env`. `supabase/functions/.env` is only read by `supabase functions serve`. Therefore `scripts/dev-start.sh` MUST `set -a; source supabase/functions/.env; set +a` BEFORE `supabase start` so both GoTrue (which reads `SEND_EMAIL_HOOK_SECRET` for config interpolation) and the function share the full env. A `docker restart` of the edge container reloads code but NOT env; env changes require a full `supabase stop && supabase start`.

### Logo URL: relative path resolved at runtime

`seed.sql` sets `logo_url = '/email-logo.png'` (relative path). `getBrand()` (Deno adapter) resolves it to an absolute URL using `NEXT_PUBLIC_SITE_URL` at runtime. This makes the seeded value correct for all environments (local/staging/prod) without per-environment seed variants. Forks that want a CDN-hosted logo replace the value with an absolute URL in `app_settings`.

The baked HTML pipeline (SMTP fallback, `render-auth-emails.ts`) passes `logoUrl={undefined}`, so `EmailLayout` renders the `appName` wordmark. Live hook emails get the logo; baked fallback emails get the wordmark. This is intentional.

### Error handling: fail-loud, never silent

When `send-email-hook` is enabled, GoTrue has no fallback if the function fails. A silent 200 on failure would mean no auth email goes out and users cannot confirm signups or reset passwords, with zero feedback. The contract:

- Any send/render/validate failure returns 5xx (GoTrue retries).
- `token_hash` empty or missing: throws -> 5xx (a broken link must never be sent).
- Logs never include `token`, `token_hash`, or recipient email local-part (only `***@domain`).
- GoTrue `describe.skipIf` auth errors to anti-enumerate; the function must not surface internals.

### ADR-0080 two-adapters parity

React Email templates exist in two adapters:
- **Node** (`apps/web/lib/email/templates/*.tsx`): used by the baked HTML pipeline and the welcome email.
- **Deno** (`supabase/functions/send-email-hook/templates/*.tsx`): used by the hook at runtime.

Both adapters share the same `getBrand()` interface (including `resolveLogoUrl` exported from `_shared/get-brand.ts` and mirrored in `apps/web/lib/email/get-brand.ts`). Any change to a template or the brand resolution logic must land in both adapters in the same review cycle per ADR-0080.

### Idempotency

An in-memory `Map<token_hash:action, timestamp>` with 5-minute TTL deduplicates replayed requests within the edge function's instance lifetime. Production-grade upgrade (noted as the seam): replace the Map with a `sent_email_dedup` table or a `integration_logs` row keyed on token_hash+action to survive cold starts and multiple instances.

## Consequences

**Positive:**
- All GoTrue auth emails now have dynamic sender name (`${appName} <address>`) and brand logo (when configured), matching the welcome email.
- One env var (`LOCAL_EMAIL_CAPTURE`) routes all emails to Mailpit for AI/automated tests, consuming zero Resend quota.
- Human developers with `LOCAL_EMAIL_CAPTURE=false` (or unset) receive real auth emails locally.
- Action URLs correctly point to the Next.js app origin (`:3000`), not the GoTrue origin (`:54321`).
- ADR-0110 (`/confirm` contract) is preserved: all links use `token_hash + type` routed through the existing verify-OTP gateway.
- ADR-0109 E2E strategy is updated: local E2E now captures auth emails via `LOCAL_EMAIL_CAPTURE=true` + Mailpit API, replacing the old "always Mailpit" fallback.

**Negative / guards:**
- Two-adapter maintenance burden: templates exist in both Node and Deno; changes must land in both (ADR-0080 reviewers enforce this).
- Local startup race: the edge function must be live before GoTrue calls it. `dev-start.sh` health-polls `/functions/v1/send-email-hook` after `supabase start`.
- `LOCAL_EMAIL_CAPTURE` MUST NEVER be set in production secrets. The Deno TCP path (`rawSmtpSend`) is local-only; production Supabase edge runtimes block outbound TCP.
- The idempotency Map is single-instance. Until upgraded to a durable store, retries from a new cold-start instance will re-send. Acceptable for current traffic; the seam is documented for upgrade.

## Production rollout (CRITICAL — not automatic)

The hook is enabled in local dev via `supabase/config.toml`. It is NOT active in production automatically. The `[auth.hook.send_email]` block in `config.toml` applies only to locally-hosted Supabase. For a hosted project:

1. **Deploy the function:** `supabase functions deploy send-email-hook --project-ref <ref>` (or via CI).
2. **Set the secret:** `supabase secrets set SEND_EMAIL_HOOK_SECRET=v1,whsec_<base64> --project-ref <ref>`.
3. **Enable the hook in the Dashboard:** Authentication > Hooks > Send Email > enable, point to the deployed function URL.
4. **Verify:** trigger a password-reset to a real address and confirm the email arrives from the correct sender with a working link.

Without these four steps, the production project ignores the hook and GoTrue uses whatever SMTP path was previously configured.

## Reconciliation with prior ADRs

- **ADR-0110** (email-link-auth-flow): unchanged. The hook builds `/confirm?token_hash=X&type=Y` URLs, which feed the same `verifyOtp` gateway documented in ADR-0110. The PKCE flow for BROWSER-delivered `?code=` links (signup via email redirect) is a different surface and is not touched.
- **ADR-0111** (email-activation-and-dry-strategy): welcome-email idempotency (`has_welcome_email` + `log_email` 23505 guard) is unchanged. The hook covers GoTrue-side emails; the welcome Route Handler remains on the Node side.
- **ADR-0121** (email-design-system): the hook renders the Deno adapter of the React Email templates defined in ADR-0121. The `EmailLayout` component is NOT used by hook templates (they have a simpler manual header); alignment is intentional (baked HTML is the SMTP fallback, less frequent; the hook is the live path). ADR-0080 parity applies to visible content semantics.
- **ADR-0109** (E2E testing strategy): local E2E now uses `LOCAL_EMAIL_CAPTURE=true` + Mailpit API to capture auth emails, replacing the implicit "always Mailpit because SMTP is disabled" behavior. The test identity resolution order (`.claude/test-identity.local.yml` -> seed users -> Mailpit) is unchanged.
- **ADR-0080** (two-adapters drift): the `getBrand()` function (`resolveLogoUrl`, return shape) must stay in parity between `apps/web/lib/email/get-brand.ts` and `supabase/functions/_shared/get-brand.ts`. The hook is the first consumer to add a Deno template adapter with runtime logo resolution.

## Alternatives considered

**Keep baked HTML templates + string substitution.** Rejected: cannot support dynamic sender name or runtime logo resolution (values are baked at build time, not runtime). Also would not unify the `LOCAL_EMAIL_CAPTURE` routing with the welcome email.

**Reuse the existing `build-auth-templates.sh` HTML inside the hook.** Rejected: the hook would need to read files from the filesystem (not available in Deno edge runtime) and substitute brand strings. Complexity equals building the Deno templates without the runtime benefit. Also contradicts ADR-0121 decision 4 (which is now superseded by this ADR for the live path).

**Denomailer or x/smtp for Mailpit transport.** Rejected during implementation: both refuse to operate over a no-TLS socket (Mailpit dev SMTP is plaintext). `rawSmtpSend()` over `Deno.connect` is the only approach that works without TLS.

## react-email version parity (C6 / DEBT-018): RESOLVED 2026-06-02

**Both adapters now pin `@react-email/components@1.0.10`** — Node templates (`apps/web/lib/email/templates/`, `^1.0.10`) and Deno templates (`supabase/functions/send-email-hook/templates/` + the hook's `render` import). ADR-0080 render parity holds: same major version on both paths.

**What the original wont-fix claim got wrong:** a first pass concluded `1.0.10` "accesses `process.env` at import time and fails in the Deno edge sandbox". That was a misdiagnosis — the symptom was actually a slow/hung first-time npm download of `react@19` + `@react-email/components@1.0.10`, not an import crash. Once the packages are cached, `1.0.10` imports (66 exports) AND renders the full component tree (`Img`, `Heading`, `Text`, `Button`, `Hr`) to valid table-based HTML in the Supabase edge runtime. Verified 2026-06-02 via a live recovery E2E through the hook: HTTP 200, dynamic sender, logo `<img>`, and a correct `/confirm` button URL.

**Local tooling note:** running `deno test` on the hook needs `--node-modules-dir=auto` (npm specifiers); `deno check` uses `--node-modules-dir=none`. The first run after a clean cache downloads ~the react-email + react graph (can take a minute); subsequent runs are instant.

DEBT-018 is closed.
