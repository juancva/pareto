---
ID: CTX-STATE-002
TITLE: Subscription Lifecycle
AI_CONTEXT: Load when implementing billing, plan changes, or subscription state management.
DEPENDENCIES:
  - ../domain-rules/commerce-rules.md
STATUS: not-implemented
---

# Subscription Lifecycle

Not implemented yet. Document here when Stripe subscriptions are built.

## Expected States

```
trialing --> active --> past_due --> canceled --> expired
```

## What to Document

- All valid states and their meaning
- Valid transitions with Stripe webhook events that trigger them
- Grace period rules (past_due duration before cancellation)
- Feature access per state (what is available in trialing vs active vs past_due)
- Downgrade/upgrade logic
- ASCII state diagram with webhook event labels

## Related Standards

- See `agent-os/standards/integrations/stripe-integration.md`
- See `agent-os/standards/supabase/webhook-handling.md`
