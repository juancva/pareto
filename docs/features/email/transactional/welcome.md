---
TITLE: Welcome Email — Transactional Send
AI_CONTEXT: Load when implementing or debugging the post-signup welcome email flow. Covers Route Handler, DRY trigger, idempotency design, and web/mobile parity.
DEPENDENCIES:
  - ../README.md
  - ../../../architecture/technical-inventory/routes.md
  - ../../../architecture/technical-inventory/db-functions.md
  - ../../../decisions/0111-email-activation-and-dry-strategy.md
TECH:
  - nextjs
  - resend
  - supabase
STATUS: active
---

# Welcome Email

Transactional welcome email sent immediately after sign-up. Part of email Track A (ADR-0111).

## Flow

```
sign-up-form.tsx (web) ──┐
                          ├─→ triggerWelcomeEmail(accessToken, baseUrl)
sign-up.tsx (mobile) ────┘       [packages/utils/src/email.ts]
                                           │
                                           ▼
                          POST /api/auth/post-signup-email
                          [apps/web/app/api/auth/post-signup-email/route.ts]
                                           │
                                    Bearer JWT auth
                                    Rate limit check (in-memory token bucket)
                                    has_welcome_email(user_id) → skip if true
                                           │
                                           ▼
                          sendEmail({ template: 'welcome', ... })
                          [apps/web/lib/email/index.ts — Node adapter]
                                           │
                                  getBrand() reads app_name + support_email
                                  from get_public_app_settings() RPC
                                           │
                                           ▼
                                  Resend API call
                                           │
                          ┌────────────────┴────────────────┐
                          ▼                                  ▼
                   log_email() RPC                   logIntegration()
                   (append to email_logs)            (integration_logs)
```

## Idempotency design

`email_logs` is append-only (ADR-0111 Decision 3). Status cannot be mutated after insert. Duplicate-send prevention uses three layers:

1. **Pre-check RPC:** `has_welcome_email(user_id)` returns true if any row exists in `email_logs` with `user_id = $1 AND template = 'welcome'`. Called first; skips the Resend call if true.
2. **Post-send unique index:** `email_logs_welcome_per_user` is a partial unique index on `(user_id) WHERE template = 'welcome'`. Catches races where two concurrent calls both pass the pre-check.
3. **Error catch:** The Route Handler catches `UNIQUE VIOLATION` (SQLSTATE 23505) from the insert and treats it as a success (idempotent return, no error to client).

`log_email()` signature (8 args): `(p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata, p_user_id)`. The `p_user_id` arg was added in migration `20260525185828_welcome_email_idempotency.sql` to enable the pre-check RPC and the partial unique index.

## DRY trigger (web + mobile parity)

`triggerWelcomeEmail(accessToken: string, baseUrl: string)` in `packages/utils/src/email.ts`:
- Calls `POST /api/auth/post-signup-email` with `Authorization: Bearer <accessToken>`.
- `baseUrl` is passed so the util is environment-agnostic (web passes `process.env.NEXT_PUBLIC_SITE_URL`; mobile passes its own base URL).
- Fire-and-forget from sign-up forms: failure is logged but does not block the user session or redirect.

CORS: `POST /api/auth/post-signup-email` allows the mobile app origin via `ALLOWED_ORIGINS` env var (comma-separated allowlist). Checked against the `Origin` request header.

## Brand

`getBrand()` reads `app_name` and `support_email` from `get_public_app_settings()` (anon-accessible RPC). Brand values are runtime-configurable from Admin Settings without code changes. Node adapter: `apps/web/lib/email/get-brand.ts`. Deno mirror: `supabase/functions/_shared/email/get-brand.ts` (ADR-0080 two-adapters scope).

## Code references

| File | Role |
|------|------|
| `packages/utils/src/email.ts` | `triggerWelcomeEmail()` DRY shared trigger |
| `apps/web/app/api/auth/post-signup-email/route.ts` | Route Handler (Node runtime, Bearer JWT) |
| `apps/web/lib/email/index.ts` | `sendEmail()` Node adapter |
| `apps/web/lib/email/get-brand.ts` | `getBrand()` Node adapter |
| `apps/web/components/auth/sign-up-form.tsx` | Web caller |
| `apps/mobile/src/app/(auth)/sign-up.tsx` | Mobile caller |
| `apps/web/lib/security/rate-limit.ts` | In-memory token bucket (DEBT-016: upgrade path to RPC-based on first multi-region deploy) |
| `supabase/migrations/20260525185828_welcome_email_idempotency.sql` | `has_welcome_email`, `log_email` 8-arg, partial unique index |

## Tests

Pending P6. No tests exist yet for this flow.
