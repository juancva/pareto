---
TITLE: Email Confirmation — AUTH-Delegated
AI_CONTEXT: Load when understanding how email confirmation works in this template. Explains why there is no custom Route Handler and how Supabase Auth owns this flow.
DEPENDENCIES:
  - ../README.md
  - ../auth/README.md
  - ../../../decisions/0111-email-activation-and-dry-strategy.md
TECH:
  - supabase
  - resend
STATUS: active
---

# Email Confirmation

Email confirmation is delegated entirely to Supabase Auth (email Track B, ADR-0111 Decision 1). There is no custom Route Handler for this flow.

## Why no custom Route Handler

Supabase Auth owns email confirmation for three reasons:

1. **Anti-enumeration protection:** Auth confirmation links are one-time-use OTP tokens. The `/confirm` route handler (`app/(auth)/confirm/route.ts`) calls `verifyOtp()` which handles expiry and replay prevention. Reimplementing this in a custom handler risks introducing subtle token-replay bugs.
2. **Link/token lifecycle:** Supabase manages token generation, expiry windows (configurable in `supabase/config.toml`), and secure delivery. Intercepting this with a custom handler adds no value and creates drift.
3. **Branded delivery:** The confirmation email is sent via Resend SMTP (native integration). HTML branding is applied via `supabase/templates/confirmation.html.tmpl`. No server-side code required for branding.

## How it works

```
User signs up
      │
      ▼
Supabase Auth generates OTP token
      │
      ▼
Resend SMTP (native integration) delivers confirmation email
   Template: supabase/templates/confirmation.html.tmpl
   Brand tokens: {{APP_NAME}}, {{SUPPORT_EMAIL}} substituted by
   scripts/build-auth-templates.sh at deploy time
      │
      ▼
User clicks confirmation link → GET /confirm?token_hash=...&type=signup
      │
      ▼
app/(auth)/confirm/route.ts → verifyOtp() → redirect to DEFAULT_AUTHENTICATED_ROUTE
```

## Template

`supabase/templates/confirmation.html.tmpl` is the tracked source. `scripts/build-auth-templates.sh` runs `sed` to substitute `{{APP_NAME}}` and `{{SUPPORT_EMAIL}}` from `get_public_app_settings()` into a gitignored `.html` file consumed by Supabase. See `docs/features/email/auth/README.md` for the full template build process.

## Related

- Full AUTH email docs: [`../auth/README.md`](../auth/README.md)
- `/confirm` route handler inventory: `docs/architecture/technical-inventory/routes.md`
- Resend SMTP config: `docs/infrastructure/email-provider/resend/smtp-config.md`
