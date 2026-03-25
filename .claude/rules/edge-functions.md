---
paths:
  - "supabase/functions/**"
---

# Edge Function Standards

## Error Tracking (MANDATORY)

Every edge function MUST have dual error coverage:

1. **Primary** — External error service (Sentry, PostHog, or equivalent) for alerting and triage
2. **Fallback** — Database logging (`system_logs` table or equivalent) for reliable retention when external services fail

Every `catch` block must fire BOTH. The external service is best-effort (never throws); the DB log is the reliable fallback.

## Shared Utilities

Edge functions should share common utilities from `supabase/functions/_shared/`:
- CORS headers handler
- Error logging helpers
- External service initialization (Sentry, etc.)

Check `_shared/` BEFORE creating new helpers — avoid duplication.

## Checklist for new or edited edge functions

- [ ] Error service initialized at module level (idempotent)
- [ ] Every `catch` block calls BOTH error tracking methods
- [ ] Function registered in technical inventory (if project uses DAC)
- [ ] CORS handled via shared utility

## Serverless Webhook Reliability

When building or reviewing edge functions that receive webhooks (Stripe, Resend, Clerk, etc.) or handle multi-step processing:

### Response-First Pattern (default for webhooks)
- Separate critical path (signature verify, DB write, status update) from non-critical (emails, analytics, cleanup)
- Return 200 to the webhook provider BEFORE non-critical work
- Invoke a separate async edge function for non-critical steps
- Applies to ANY edge function taking > 500ms, not just payment flows

### When to escalate
- Flow handles money or access grants: add reconciliation cron
- Flow is payment-critical: consider webhook queue pattern (signature + INSERT + 200, separate processor)

### Proactive checks
When creating or reviewing webhook handlers:
1. Measure total handler time (signature to response). Flag if > 1s.
2. Check if emails or external API calls happen before the response. Flag as should-fix.
3. Verify idempotency (safe to replay). Required for reconciliation.
4. Check for reconciliation mechanism on payment/access flows. Flag if missing.

### Cross-reference
Full standard: `agent-os/standards/supabase/serverless-webhook-reliability.md`
