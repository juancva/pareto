---
TITLE: Email Events Model — Delivery Tracking
AI_CONTEXT: Load when implementing or debugging email delivery status tracking, or when understanding why email_logs.status is immutable and delivery status is derived from email_events.
DEPENDENCIES:
  - ./README.md
  - ../../../../architecture/technical-inventory/db-functions.md
  - ../../../../architecture/technical-inventory/triggers.md
  - ../../../../decisions/0111-email-activation-and-dry-strategy.md
TECH:
  - supabase
  - resend
STATUS: active
---

# Email Events Model

## Design principle

`email_logs` is append-only (ADR-0111 Decision 3). The `status` column is set at insert time and NEVER updated. `enforce_append_only()` trigger on `email_logs` raises `42501` on any UPDATE or DELETE.

Delivery status is derived from `email_events`, a separate append-only table that receives one row per Resend webhook event. Status is computed by `get_email_delivery_status()` using precedence ordering.

This design avoids the "mutable status" anti-pattern, which would require UPDATE access on `email_logs` and risk race conditions between the send path and the webhook path.

## email_events table

Append-only log of Resend delivery events. One row per event per email.

| Column | Type | Notes |
|--------|------|-------|
| `id` | bigserial PK | |
| `email_log_id` | uuid FK → email_logs.id | Links event to the send record |
| `svix_id` | text UNIQUE | Resend/Svix message ID for deduplication |
| `event_type` | text | `email.delivered`, `email.opened`, `email.bounced`, `email.complained`, `email.delivery_delayed`, `email.sent` |
| `metadata` | jsonb | Raw Resend event payload |
| `created_at` | timestamptz | Auto-set |

`append_only_email_events` trigger: same `enforce_append_only()` function, BEFORE UPDATE OR DELETE. Migration: `20260525194545_email_events.sql`.

`svix_id` has a UNIQUE constraint. Duplicate webhook deliveries (Svix retries) are silently ignored via a unique violation catch in `record_email_event()`.

## get_email_delivery_status(p_email_id)

Returns the current delivery status for an email by reading `email_events` and applying precedence ordering. Never reads or writes `email_logs.status`.

Precedence (highest to lowest):
```
complained > bounced > opened > delivered > delivery_delayed > sent
```

Returns the highest-precedence event type seen, or `NULL` if no events exist yet (webhook not received).

Migration: `20260525194545_email_events.sql`.

## record_email_event(p_email_id, p_svix_id, p_event_type, p_metadata)

Inserts one row into `email_events`. Called by the `resend-webhook` Edge Function after Svix signature verification. Catches `23505` (unique violation on `svix_id`) and returns silently — deduplication at the DB layer.

Migration: `20260525194545_email_events.sql`.

## Why Track C is optional

The webhook and `email_events` table give delivery observability but are not required for the template to function. APP emails go out, get logged in `email_logs`, and the app works. Track C adds delivery visibility on top. Forks that skip Resend webhook setup simply have no rows in `email_events`.

## Related

- Webhook endpoint: [`./webhook.md`](./webhook.md)
- DB functions: `docs/architecture/technical-inventory/db-functions.md`
- DB triggers: `docs/architecture/technical-inventory/triggers.md`
