# ADR-0126: Supabase Auth emails go through the Send Email Hook

Accepted, 2026-06-02.

## Context

Auth emails used static templates and SMTP, apart from the welcome email. They lacked the brand and linked to the
wrong host, and could not be captured together with the rest. Includes the former ADR-0111.

## Decision

The Edge Function `send-email-hook` renders and sends every auth email.

- The webhook signature, with a time window, is its only authentication, so `verify_jwt` is off.
- Links are built from `NEXT_PUBLIC_SITE_URL`, not from the `site_url` in the payload, which is the auth server.
- A failure returns an error status. A silent 200 would leave users without an email and without a reason.
- `LOCAL_EMAIL_CAPTURE=true` sends all mail to Mailpit. Never set it in production.
- The welcome email is sent by a Route Handler, once per user: it checks before sending, and a unique index
  covers the race. `email_logs` is append-only, so delivery status is computed from `email_events`.

## Consequences

- `supabase/config.toml` enables the hook only locally. In a hosted project, deploy the function, set its secret
  and enable the hook in the dashboard: `docs/integrations/email-resend.md`.
- Locally the function reads its variables when Supabase starts. After changing them, stop and start it.
- Templates exist for Node and for Deno (ADR-0080).
- Duplicate protection lives in memory, so a retry on another instance can send twice. Accepted.
