---
TITLE: Edge Functions Inventory
AI_CONTEXT: DRY Guard -- check before creating any new Edge Function.
DEPENDENCIES:
  - ./db-functions.md
TECH:
  - supabase
  - nextjs
STATUS: active
---

# Edge Functions Inventory

## Edge Functions (Shipped)

| Function     | Description                                                                                                                                          | Trigger   | Auth Type                                  | File                             |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------ | -------------------------------- |
| `send-email` | Sends transactional emails via Resend; accepts `{ to, subject, template, props }` JSON body; runtime type validation guards `to` and `template` fields (`typeof` + `length` check, returns 400 on invalid input); logs delivery to `email_logs` via `log_email` RPC | HTTP POST | Service role JWT (called server-side only) | `supabase/functions/send-email/` |
| `send-push`  | Sends push notifications to one or more users via Expo Push API. Payload `{ user_ids, title, body?, type? }`. Inserts `notifications` rows first (audit-first), fetches `push_tokens` via RPC, batches in chunks of 100. Handles `DeviceNotRegistered` by calling `delete_stale_push_tokens`. `timingSafeEqual` auth on Authorization header. 10s `AbortController` timeout per batch. | HTTP POST | Service role only (`timingSafeEqual` header check rejects user JWTs) | `supabase/functions/send-push/` |
| `storage-create-upload-url` | Calls `create_user_file` RPC first (DB row + ownership), then mints the signed upload URL for the `files` or `temp` bucket. Order avoids orphan signed URLs on RPC failure. Validates bucket, MIME, size, optional entityType client input. Rate-limited 20 req/min per user with per-operation key `storage:create:{user.id}`. Replaces the deleted `createUploadUrl` Server Action. ADR-0090. | HTTP POST | Bearer JWT via `supabase.auth.getUser()`; user-scoped client enforces RLS in the underlying RPC | `supabase/functions/storage-create-upload-url/` |
| `storage-confirm-file` | Confirms a previously uploaded file by linking it to an entity via `confirm_user_file` RPC. Idempotent: re-confirming the same `(entity_type, entity_id)` succeeds without duplicate audit. Different entity returns 409. Audit `log_event` is fire-and-forget (does not block the response). Rate-limited 20 req/min per user with per-operation key `storage:confirm:{user.id}`. Replaces `confirmFileUpload` Server Action. ADR-0090. | HTTP POST | Bearer JWT via `supabase.auth.getUser()` | `supabase/functions/storage-confirm-file/` |
| `storage-delete-file` | Soft-deletes a file via `soft_delete_user_file` RPC (DB row first, then Storage object). Orphan-storage on storage-side failure is recoverable via janitor cron. Audit `log_event` is fire-and-forget. Rate-limited 20 req/min per user with per-operation key `storage:delete:{user.id}`. Replaces `deleteFile` Server Action. ADR-0090. | HTTP POST | Bearer JWT via `supabase.auth.getUser()` | `supabase/functions/storage-delete-file/` |
| `resend-webhook` | Resend delivery event webhook handler. Verifies Svix HMAC-SHA256 signature (timing-safe) + 300s replay window. Returns HTTP 200 before DB writes (response-first). Calls `record_email_event()` RPC to append to `email_events`; deduplicates via `svix_id` unique constraint. `verify_jwt=false` — Svix signature is the auth mechanism. Optional Track C (ADR-0111): app functions without it. | HTTP POST (Resend/Svix) | Svix HMAC (`RESEND_WEBHOOK_SECRET`); `verify_jwt=false` | `supabase/functions/resend-webhook/` |
| `send-email-hook` | GoTrue Send Email Hook — intercepts ALL auth emails (signup, recovery, magic link, email change, reauthentication) before delivery. Renders branded React Email templates in Deno and routes to Mailpit (when `LOCAL_EMAIL_CAPTURE=true`) or Resend (production). Pipeline: body-cap (32 KB) -> Standard Webhooks HMAC-SHA256 signature verify (fail closed: 401) -> payload validation -> idempotency dedup (token_hash+action, 5-min TTL) -> URL reconstruction via `buildActionUrl()` (uses `NEXT_PUBLIC_SITE_URL`, NOT `email_data.site_url`) -> `getBrand()` (appName; logoUrl a Storage constant derived from `SUPABASE_URL`) -> React Email render -> `sendViaTransport()`. NEVER returns 200 on failure (GoTrue retries on 5xx; silent failures mean users cannot sign up or reset passwords). `verify_jwt=false` — Standard Webhooks signature is the sole auth. ADR-0126. | HTTP POST (GoTrue hook) | Standard Webhooks HMAC-SHA256 (`SEND_EMAIL_HOOK_SECRET`); `verify_jwt=false` | `supabase/functions/send-email-hook/` |

## Edge Function Shared Utilities (`supabase/functions/_shared/`)

Shared Deno modules available to all Edge Functions via import. Not deployed as standalone functions.

| Module                    | File                                       | Description                                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `envelopeOk` / `envelopeError` | `supabase/functions/_shared/envelope.ts` | Builds typed response envelopes enforcing the `{ data, error }` contract. `envelopeOk<T>(data, init?)` returns HTTP 200 (or custom status) with `{ data, error: null }`. `envelopeError(code, message, status, init?)` returns 4xx/5xx with `{ data: null, error: { code, message } }`. Both accept optional `origin` for CORS headers. Exports `Envelope<T>`, `EnvelopeSuccess<T>`, `EnvelopeFailure`, `EnvelopeError` types. SSoT: `agent-os/standards/supabase/response-envelope.md`. |
| `logger`                  | `supabase/functions/_shared/logger.ts`     | Structured JSON logger for Deno Edge Functions. Exports `log(level, message, context?)` and level-specific helpers (`logInfo`, `logWarn`, `logError`). Outputs JSON to stdout for Supabase log aggregation. |
| `rateLimitKeyFromRequest` | `supabase/functions/_shared/rate-limit.ts` | Extracts a rate-limit key from a Deno `Request` (e.g. IP from `x-forwarded-for`). Used by the in-memory rate limiter.                                                                                       |
| `InMemoryRateLimiter`     | `supabase/functions/_shared/rate-limit.ts` | Token-bucket in-memory rate limiter for Deno Edge Functions. Accepts `{ maxRequests, windowMs }`. Warns that state resets on cold starts; suitable for soft limits, not strict enforcement.                 |
| `ALLOWED_UPLOAD_BUCKETS`, `ALLOWED_ENTITY_TYPES`, `ALLOWED_MIME_TYPES`, `MIME_EXTENSIONS`, `FILE_UPLOAD_MAX_SIZE_BYTES` | `supabase/functions/_shared/storage-constants.ts` | Storage allowlists consolidated from all three storage EFs into a single Deno-importable module. Mirrors `packages/storage/src/_internal/constants.ts` (TS) and `is_valid_entity_type()` SQL helper (DB). Forks extending entity types must update all three locations. Added in Group B fixes (PR #15). |
| `sendViaTransport` | `supabase/functions/_shared/send-email-transport.ts` | Email transport router for the `send-email-hook`. Routes outbound email to Mailpit (when `LOCAL_EMAIL_CAPTURE=true`) via `rawSmtpSend()` (bare `Deno.connect` SMTP conversation over plaintext socket; standard Deno SMTP libs refuse no-TLS sockets) or to Resend (via `_shared/email.ts`). macOS SMTP target: `host.docker.internal:54325`. Linux: `MAILPIT_HOST` env var override. Mailpit path is local-only; production edge runtimes block outbound TCP. ADR-0126. |
| `getBrand` / `buildEmailLogoUrl` | `supabase/functions/_shared/get-brand.ts` | Deno adapter (ADR-0080 mirror of `apps/web/lib/email/get-brand.ts`). Calls `get_public_app_settings` RPC to fetch `app_name`, `postal_address`, `support_email`. `logoUrl` is NOT a setting: `buildEmailLogoUrl()` derives it as a constant from `SUPABASE_URL` (`/storage/v1/object/public/app-assets/branding/email-logo.png`), rewriting the local `kong:8000` gateway host to `127.0.0.1:54321`; empty base URL returns `undefined` (not `""`) to prevent `<Img src="">`. Throws if `app_name` row is missing (loud cold-start misconfiguration). ADR-0126, ADR-0130. |

## Client Invoker (`lib/supabase/edge.ts`)

Typed wrapper for calling Edge Functions from the Next.js app server.

| Export               | File                   | Description                                                                                                                                                                                           |
| -------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invokeEdgeFunction` | `lib/supabase/edge.ts` | Generic typed wrapper around `supabase.functions.invoke()`. Accepts `(name, body?, options?)` and returns `{ data: T, error: null } \| { data: null, error: EdgeFunctionError }`. Uses RORO envelope. |
| `EdgeFunctionError`  | `lib/supabase/edge.ts` | Custom error class with `status` (HTTP status), `code` (string), and `message`. Thrown/returned when the Edge Function returns a non-2xx response or the Supabase client reports an invocation error. |

## Related Standards

- See `agent-os/standards/supabase/edge-function-design.md`
- See `agent-os/standards/supabase/edge-function-organization.md`
