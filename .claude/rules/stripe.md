---
paths:
  - "apps/web/**/*stripe*"
  - "apps/web/**/*payment*"
  - "apps/web/**/*checkout*"
  - "supabase/functions/**/stripe*"
---

# Stripe Standards

Stripe handles real money. Full HOW + Connect charge model: the `standards` skill (`fintech-principles`) + the `project-standards` skill (`integrations`).

**Inviolable:** verify webhook signature + prevent replay (idempotency keys) on every Stripe endpoint.
