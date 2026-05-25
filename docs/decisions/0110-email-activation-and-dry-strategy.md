---
ID: ADR-0110
TITLE: Email activation, append-only logging, web/mobile DRY, and Resend transport
AI_CONTEXT: Load when working on transactional/AUTH email, the welcome flow, email idempotency, the Resend webhook, email delivery status, or the email seam. Defines how email is triggered, branded, deduplicated, transported, and observed, and why email_logs idempotency uses pre-check + post-send insert (NOT claim-then-update) because email_logs is append-only.
DEPENDENCIES:
  - docs/decisions/0108-testsprite-discovery-layer.md
  - docs/decisions/0109-email-link-e2e-testing-strategy.md
  - docs/decisions/0080-two-adapters-drift.md
  - docs/decisions/0062-backend-layer-selection.md
  - docs/decisions/0089-cross-platform-feature-parity.md
TECH: [supabase, nextjs, expo, resend, deno]
---

# 0110. Email activation, append-only logging, web/mobile DRY, and Resend transport

**Date:** 2026-05-25
**Status:** accepted

## Context

The template shipped email scaffolding (the `lib/email/sendEmail()` seam, a Deno mirror, React Email templates, the `send-email` Edge Function, `email_logs`) but nothing triggered it, brand strings were hardcoded `"Pareto"`, there was no Resend webhook, no Supabase Auth SMTP for staging/prod, and no mobile parity. This ADR records the decisions made activating it end-to-end as a fork-ready, reference-grade capability, honoring ADR-0108/0109 (Mailpit local, no auto-confirm, no `admin.generateLink`, real testable flow).

## Decisions

### 1. One seam; two surfaces
All APP email outbound flows through the single seam `apps/web/lib/email/index.ts` (`sendEmail`). Transport (Resend) is chosen by env at the seam, never per-feature. AUTH email (signup confirmation, password recovery, email change, magic link) is delegated to Supabase Auth's SMTP, NOT to a custom Route Handler. We only brand the HTML templates Supabase Auth renders. Consequence: no custom endpoint for recovery/email-change; anti-enumeration and link/token handling are inherited from Supabase Auth.

### 2. Brand from `app_settings` at runtime (zero hardcoded brand)
`getBrand()` (Node `apps/web/lib/email/get-brand.ts` + Deno mirror) reads `app_name` + `support_email` from `app_settings` via `get_public_app_settings()`. AUTH templates cannot read runtime brand (GoTrue Go templates expose only a fixed variable set, no `.Data.*`), so brand is **baked at install** via `scripts/build-auth-templates.sh` (sed substitution of `{{APP_NAME}}`/`{{SUPPORT_EMAIL}}` placeholders into gitignored `.html` outputs; `.html.tmpl` sources are tracked).

### 3. `email_logs` is append-only; idempotency and status reflect that (the load-bearing decision)
`email_logs` carries the `append_only_email_logs` trigger (UPDATE/DELETE raise). This invalidated the initial "insert a `pending` claim row, then UPDATE it to `sent`" design. Final design:
- **Welcome idempotency** = `has_welcome_email(user_id)` pre-check (skips the common sequential double-fire) + the welcome row inserted ONCE post-send with `status='sent'` + `provider_id`, guarded by a partial unique index `email_logs_welcome_per_user`; a rare concurrent double-fire surfaces as `23505` which the Route Handler catches and treats as already-sent. The row is inserted ONLY on send success (a failed send leaves no row, so retries are allowed).
- **Delivery status is DERIVED, never mutated.** `get_email_delivery_status(email_id)` computes the current status from `email_events` by precedence (`complained > bounced > opened > delivered > delivery_delayed > sent`), so out-of-order webhook delivery (a `bounced` arriving after a `delivered`) is correct. `email_logs.status` is the immutable insert-time fact; we never UPDATE it.
- **Trade-off accepted:** a fully race-proof claim-before-send would need mutable state or a dedicated claims table. For a low-severity welcome email, pre-check + post-send + 23505 is the correct, simplest design under append-only; the residual rare concurrent double-send is acceptable and documented.

### 4. Web/mobile DRY via a shared HTTP trigger
The welcome email is sent by a Route Handler (`POST /api/auth/post-signup-email`, Node runtime) chosen over a Server Action because both web and mobile call it (ADR-0062, ADR-0089). Both apps import `triggerWelcomeEmail(accessToken, baseUrl)` from `@pareto/utils` and fire it post-signup, fire-and-forget, gated on session presence. Mobile reuses everything except the JSX render (which stays server-side in the Route Handler); the HTTP+JWT call is the contract. CORS allowlists the mobile origin via `ALLOWED_ORIGINS`.

### 5. ADR-0080 two-adapters scope
Only `welcome.tsx` is Node-only (rendered in the Route Handler). Password-reset and email-change are no longer APP emails (moved to Supabase Auth), so they were removed from the `send-email` Edge Function. The generic `sendEmail` seam keeps Node+Deno parity. `log_email` gained a `p_user_id` arg in both the RPC and its callers in the same cycle.

### 6. Transport: native integrations, local always Mailpit
- Local: Mailpit (`:54324`) for AUTH; dev fallback for APP. `config.toml` SMTP stays commented. NEVER Resend locally (ADR-0109).
- Staging/prod AUTH SMTP: native Resend to Supabase integration (1-click, forker default) or Management API `PATCH .../config/auth` (scriptable alt). Neither touches `config.toml`.
- `RESEND_API_KEY` into Vercel via the native Resend to Vercel integration, marked Production-only so Preview deploys never send real mail.

### 7. Webhook = decoupled optional reference capability (Track C)
The Resend webhook (`supabase/functions/resend-webhook`) is NOT required for email to work; it is an optional, separately-shippable capability positioned as the canonical secure-webhook reference (Svix HMAC over `${svix_id}.${svix_timestamp}.${body}` with the `whsec_` base64-decoded key, timing-safe compare, multi-`v1` accept, 300s replay window, `svix_id` dedup via `email_events` UNIQUE, response-first 200, never 4xx on unknown event types). `verify_jwt = false` for this function (the signature is the auth). Forks reuse the pattern for Stripe/RevenueCat/Twilio.

### 8. Rate limit + tooling
The Route Handler reuses the existing `apps/web/lib/security/rate-limit.ts` (in-memory token bucket; documented upgrade to an RPC `rate_limit_check` on first multi-region prod deploy OR first abuse incident; it is defense-in-depth, the DB unique index is the real guard). Tooling follows the new CLI-first rule (`tool-cli-first-policy.md`): the Resend CLI is the default driver (setup, smoke, webhook registration), MCP is fallback.

## Consequences

- A welcome email is sent once per user, web or mobile, branded from `app_settings`, idempotent, observable (if Track C is enabled) without ever mutating the immutable log.
- Forkers run `/setup-providers`, answer brand prompts, click the native integrations, optionally enable the webhook, and get a working branded email system.
- A fresh checkout must run `build-auth-templates.sh` before `supabase db reset` (config references the gitignored baked `.html`). `pnpm dev:start` and `/setup-providers` bake first.

## Alternatives rejected

- Claim-then-update idempotency (broken by append-only).
- Mutable `email_logs.status` updated by the webhook (broken by append-only; also corrupts under out-of-order events).
- Custom Route Handlers for recovery/email-change (ADR-0109 delegates to Supabase Auth).
- A generic multi-source `webhook_events_seen` table now (YAGNI; `email_events.svix_id` dedups Resend; a second provider adds its own when there is signal).
