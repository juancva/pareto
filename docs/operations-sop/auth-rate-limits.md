---
TITLE: Auth Rate Limits Inventory
AI_CONTEXT: Load when debugging rate-limit errors, configuring GoTrue limits, or evaluating email deliverability constraints.
DEPENDENCIES:
  - ../../supabase/config.toml
  - ../integrations/email-resend-setup.md
TECH: [supabase, auth, email]
---

# Auth Rate Limits Inventory

Operational reference for all rate limits that affect auth flows in this project.
Values are sourced from `supabase/config.toml` and GoTrue defaults.

---

## 1. GoTrue rate limits (`[auth.rate_limit]`)

All values are per-IP unless noted. Configured in `supabase/config.toml` under `[auth.rate_limit]`.

| Key | Configured value | Window | What it controls |
|---|---|---|---|
| `email_sent` | **2/h** | per hour, per project | Total auth emails sent (signup confirm, magic link, password reset). **Only enforced when custom SMTP is configured** — see bundled SMTP gotcha below. |
| `sign_in_sign_ups` | **10** | per 5 min, per IP | Sign-in and sign-up attempts (excludes anonymous). |
| `token_refresh` | **150** | per 5 min, per IP | Session refresh calls. SDK-friendly default; not a brute-force vector. |
| `token_verifications` | **10** | per 5 min, per IP | OTP and magic-link verifications. |
| `anonymous_users` | **30** | per hour, per IP | Anonymous sign-ins (disabled in this project). |
| `sms_sent` | 30 | per hour, per project | SMS OTPs (not used in this project). |

## 2. Per-email frequency (`[auth.email]`)

Configured in `supabase/config.toml` under `[auth.email]`.

| Key | Configured value | What it controls |
|---|---|---|
| `max_frequency` | **60s** | Minimum time between any two auth emails to the same address for the same email type (signup, password reset, magic link). |

**This is the limit that triggers `over_email_send_rate_limit` (Bug 3).** A user who clicks "Resend" within 60 seconds of the first email will hit this. The error message in `packages/db/src/errors.ts` communicates the ~1 minute wait without confirming if the address is registered.

## 3. Bundled SMTP gotcha (CRITICAL for forks)

Supabase provides a bundled SMTP service for hosted projects with a **hard 2 emails/hour cap per address**, regardless of the `email_sent` value in `config.toml`.

- The configured `email_sent = 2` mirrors this bundled cap.
- **Custom SMTP (e.g., Resend) is required before going live.** Without it, a user who triggers signup confirm + magic-link retry + password reset in the same hour will be locked out on the 3rd email.
- Once custom SMTP is wired, raise `email_sent` to a production-appropriate value (30-60/h recommended).
- Setup guide: `docs/operations-sop/email-resend-setup.md`.

## 4. App-level rate limits (`apps/web/lib/security/rate-limit.ts`)

In-memory sliding-window limiter used by Route Handlers. Single-instance only (resets on Vercel cold start).

| Usage | Pattern |
|---|---|
| Route Handlers calling auth or email APIs | `checkRateLimit(key, { maxRequests, windowSeconds })` |
| Key | User ID (authenticated) or IP (anonymous) |
| Upgrade path | Replace Map with Upstash Redis for distributed limiting |

Standard reference: `agent-os/standards/supabase/rate-limiting-tiers.md`.

## 5. `LOCAL_EMAIL_CAPTURE` switch (Phase B, not yet implemented)

Once the Send Email Hook is implemented (Phase B of the email design system), setting `LOCAL_EMAIL_CAPTURE=true` in `.env.local` will route all GoTrue-triggered emails to Mailpit (`http://127.0.0.1:54324`) instead of the real SMTP provider.

- **Before Phase B:** GoTrue emails always go to Mailpit in local dev because SMTP is disabled in `config.toml` by default. No env var needed.
- **After Phase B:** `LOCAL_EMAIL_CAPTURE=true` routes app-side emails (welcome, etc.) to Mailpit too, consuming zero real email rate limits during local development.

## 6. Cross-references

- `agent-os/standards/supabase/rate-limiting-tiers.md`: progressive rate-limiting tiers (in-memory vs Upstash Redis)
- `supabase/config.toml`: canonical source of all configured values
- `docs/operations-sop/email-resend-setup.md`: custom SMTP setup (required before live)
- `packages/db/src/errors.ts`: user-facing copy for `over_email_send_rate_limit`
