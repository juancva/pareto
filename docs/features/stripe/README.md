---
TITLE: Stripe Integration
AI_CONTEXT: Load when implementing payments, subscriptions, or Stripe Connect.
DEPENDENCIES:
  - ../../context/domain-rules/commerce-rules.md
  - ../../context/state-transitions/subscription-lifecycle.md
TECH:
  - stripe
  - supabase
STATUS: not-implemented
---

# Stripe Integration

Not implemented yet. Document here when Stripe is integrated.

## What to Document

- Products and prices: Stripe product catalog sync
- Subscriptions: plan creation, upgrades, downgrades, cancellation
- Checkout: Stripe Checkout or custom payment form
- Webhooks: endpoint, signature verification, event handling
- Stripe Connect: marketplace, connected accounts, transfers
- Invoices: generation, PDF download, email delivery
- Payment methods: add, remove, set default

## Related Standards

- See `agent-os/standards/integrations/stripe-integration.md`
- See `agent-os/standards/supabase/payment-security.md`
- See `agent-os/standards/supabase/webhook-handling.md`
