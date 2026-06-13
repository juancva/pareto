---
TITLE: Auth Rate Limits Inventory
AI_CONTEXT: Load when debugging rate-limit errors, configuring GoTrue limits, or evaluating email deliverability constraints.
DEPENDENCIES:
  - ../../supabase/config.toml
  - ../operations-sop/email-resend-setup.md
  - ../decisions/0126-send-email-hook-migration.md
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

Standard reference: `.claude/skills/project-standards/reference/supabase-rpc-rls.md`.

## 5. `LOCAL_EMAIL_CAPTURE` switch (ADR-0126, shipped)

The Send Email Hook (`supabase/functions/send-email-hook/`) is active as of ADR-0126. `LOCAL_EMAIL_CAPTURE` controls routing for ALL email in the system.

| Value | GoTrue auth emails | Welcome email (app-side) |
|---|---|---|
| `true` | Captured at Mailpit `http://127.0.0.1:54324` (raw SMTP via `host.docker.internal:54325`) | Captured at Mailpit (or dev-console fallback when `RESEND_API_KEY` unset) |
| unset / `false` | Sent via Resend (real delivery) | Sent via Resend (real delivery) |

**Where to set it:**
- `apps/web/.env.local` (controls the welcome email Node path)
- `supabase/functions/.env` (controls the hook Deno path)

Both must be in sync for consistent behavior. `scripts/dev-start.sh` sources `supabase/functions/.env` before `supabase start` so the hook inherits the value.

**CRITICAL:** `LOCAL_EMAIL_CAPTURE=true` MUST NEVER be set in production secrets. The Mailpit transport uses `Deno.connect` (raw TCP), which production Supabase edge runtimes block for outbound connections. Setting it in prod would cause all auth emails to fail silently.

**AI/automated test pattern:** set `LOCAL_EMAIL_CAPTURE=true` in the test environment; read captured emails via the Mailpit API `GET http://127.0.0.1:54324/api/v1/messages`. Zero real email quota consumed. This is the mechanism enabling E2E tests that verify real email flows without triggering Resend delivery.

See `docs/decisions/0126-send-email-hook-migration.md` for the full architecture.

## 6. Cross-references

- `.claude/skills/project-standards/reference/supabase-rpc-rls.md`: progressive rate-limiting tiers (in-memory vs Upstash Redis)
- `supabase/config.toml`: canonical source of all configured values
- `docs/operations-sop/email-resend-setup.md`: custom SMTP setup (required before live)
- `packages/db/src/errors.ts`: user-facing copy for `over_email_send_rate_limit`
