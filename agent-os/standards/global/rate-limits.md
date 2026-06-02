# Rate Limits

Never pick a rate-limit value by gut. Pick from the table below, or justify a deviation in a comment that cites this standard.

> **Enforced by:** Security Principal (Zero-Trust). A limit too LOW is a silent availability bug (locks out real users); a limit too HIGH is a brute-force or cost vector. Both are defects.

## Why this exists

- 2026-05-25: Pareto shipped Supabase `[auth.rate_limit] email_sent = 2` (2/hour). Real users were locked out on their 3rd email (signup confirm + magic-link retry + password reset = >2), and E2E email tests could not run more than twice per hour. The value was arbitrary, not chosen from a baseline. See ADR-0109.
- The fix is not "a bigger number"; it is "a number from a known-good baseline, with the tighten/relax trade-off understood".

## Reference table (sane defaults)

| Category | Where configured | Sane default | Tighten when | Relax when |
|---|---|---|---|---|
| Auth confirmation/recovery email | Supabase `[auth.rate_limit] email_sent` (per hour) | 30/h | No custom SMTP yet (bundled SMTP hard-caps at 2/h), abuse seen | High legit signup volume + custom SMTP (Resend/Postmark) |
| Auth SMS OTP | Supabase `[auth.rate_limit] sms_sent` (per hour) | 30/h | SMS costs money; any abuse signal | Verified high-volume use with budget |
| Sign-in / sign-up attempts | Supabase `[auth.rate_limit] sign_in_sign_ups` (per 5 min per IP) | 10 (120/h) | Credential-stuffing detected | Shared-NAT users hitting limits (raise + add CAPTCHA) |
| Token verification (OTP/PKCE) | Supabase `[auth.rate_limit] token_verifications` (per 5 min per IP) | 30 | Brute-force on OTP | n/a (verification should be cheap) |
| Session / token refresh | Supabase `[auth.rate_limit] token_refresh` (per 5 min per IP) | 150 | Almost never (not a brute-force vector) | SDK churn on flaky networks |
| Anonymous sign-ins | Supabase `[auth.rate_limit] anonymous_users` (per hour per IP) | 30 | Anonymous abuse / quota burn | Legit kiosk/guest flows |
| Webhook receivers (Stripe, Resend, RevenueCat) | Edge Function layer | No app limit; verify signature + idempotency instead | Never rate-limit (providers retry; you drop real events) | n/a |
| AI / LLM endpoints | Route Handler, per-user or per-key | 10-60 req/min per user + a token/cost budget | Cost spike, free tier | Paid tier, by plan |
| Public unauthenticated API / RPC | Edge / middleware, per IP | 60-120 req/min | Expensive query (search, export): drop to 10-20/min | Cheap cacheable reads |

## Principles

- **Pick, do not invent.** Use a table value. If you deviate, add a comment at the config site citing this standard and the reason (`// rate-limit: 5/min per ADR-X, expensive export endpoint`).
- **Too low is a bug, not "safe".** A limit that blocks a legit user on their 3rd action ships a broken product. Walk the worst-case legit journey (signup confirm + retry + reset) and confirm it fits.
- **Webhooks: signature + idempotency over rate-limiting.** Rate-limiting a webhook receiver drops real events providers will not always retry. Verify the signature and dedupe by event id instead.
- **Testable is mandatory.** A limit so low it blocks the test suite from running twice is itself a smell. If E2E cannot run, the limit is wrong (or the test env needs a relaxed value applied via config + restart).
- **Apply at the right layer.** Auth limits live in Supabase `[auth.rate_limit]` (applied on `supabase start` / `db push`); app limits live in the Edge/middleware layer, never trusted to the client.

## Code example

```toml
# GOOD: value chosen from the table, with the trade-off noted inline
[auth.rate_limit]
email_sent = 30   # rate-limits.md baseline; 2/h locked real users out on 3rd email

# BAD: arbitrary "feels secure" value that breaks legit users and tests
[auth.rate_limit]
email_sent = 2
```

## Rules

- Every rate-limit value MUST come from the table above or cite a justified deviation in a comment.
- Auth rate limits live in `supabase/config.toml` `[auth.rate_limit]`; changing them requires a Supabase restart to apply.
- Webhook receivers use signature + idempotency, not rate-limiting.
- A rate limit that blocks the legit worst-case journey or the test suite is a defect; fix the limit, do not weaken the test.

See also:
- `agent-os/standards/frontend/client-rate-limiting.md` (client-side debounce/throttle, the UI-layer complement)
- `agent-os/standards/global/backend-layer-selection.md` (which layer enforces app-level limits)
- `docs/decisions/0109-email-link-e2e-testing-strategy.md` (the incident that motivated this standard)
