---
TITLE: Resend Webhook — Delivery Event Handler
AI_CONTEXT: Load when setting up or debugging the Resend webhook integration. Covers Svix signature verification, endpoint config, deduplication, and why verify_jwt=false is correct.
DEPENDENCIES:
  - ./README.md
  - ./events-model.md
  - ../../../../architecture/technical-inventory/edge-functions.md
  - ../../../../decisions/0111-email-activation-and-dry-strategy.md
TECH:
  - resend
  - supabase
STATUS: active
---

# Resend Webhook

The `resend-webhook` Edge Function handles Resend delivery event notifications (Track C). It is optional; the template works without it.

## Endpoint

```
POST https://<project>.supabase.co/functions/v1/resend-webhook
```

`verify_jwt = false` in `supabase/functions/resend-webhook/index.ts`. This is correct: the endpoint is not called by an authenticated user but by Resend's infrastructure. JWT verification is replaced by Svix HMAC signature verification.

## Security: Svix verification

Resend uses Svix to deliver webhooks. Every request includes three headers:
- `svix-id` — unique message ID (used for dedup)
- `svix-timestamp` — Unix timestamp
- `svix-signature` — HMAC-SHA256 signatures (space-separated, multiple accepted)

Verification steps in the Edge Function:
1. Read `RESEND_WEBHOOK_SECRET` from Supabase secrets (`whsec_` prefixed base64-decoded value).
2. Construct the signed content: `svix-id.svix-timestamp.{raw body}`.
3. Compute HMAC-SHA256 with the decoded secret.
4. Compare against all `v1,<sig>` values in `svix-signature` using timing-safe comparison.
5. Reject if timestamp is older than 300 seconds (replay window).

Any verification failure returns HTTP 400 immediately before processing the payload.

## Response-first pattern

The Edge Function returns HTTP 200 before any DB writes. Resend/Svix expects a 200 within a few seconds; slow DB operations should not risk a timeout that causes Svix to retry. The function:
1. Verifies signature (fast).
2. Returns 200.
3. Calls `record_email_event()` (async, fire-and-forget from Svix's perspective, but awaited in the function body for logging).

## Deduplication

Svix may deliver the same event multiple times (at-least-once delivery). `record_email_event()` catches `23505` (unique violation on `email_events.svix_id`) and returns silently. No duplicate rows are inserted.

## Supabase secrets

Set before deploying:
```bash
supabase secrets set RESEND_WEBHOOK_SECRET=whsec_<value> --project-ref <ref>
```

The `whsec_` value is obtained from the Resend dashboard under Webhooks > signing secret.

## Event types handled

| Resend event | Stored as |
|-------------|-----------|
| `email.sent` | `sent` |
| `email.delivered` | `delivered` |
| `email.opened` | `opened` |
| `email.bounced` | `bounced` |
| `email.complained` | `complained` |
| `email.delivery_delayed` | `delivery_delayed` |

Other event types are stored verbatim in `metadata` but do not affect precedence in `get_email_delivery_status()`.

## Code reference

| File | Role |
|------|------|
| `supabase/functions/resend-webhook/index.ts` | Edge Function entry point |
| `supabase/migrations/20260525194545_email_events.sql` | `email_events` table + `record_email_event` + `get_email_delivery_status` |

## Setup

The `/setup-resend` sub-skill (part of `/setup-providers`) configures the webhook endpoint in the Resend dashboard and sets the `RESEND_WEBHOOK_SECRET` Supabase secret. See `docs/integrations/setup-providers.md`.
