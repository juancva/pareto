---
paths:
  - "src/**/*stripe*"
  - "src/**/*payment*"
  - "src/**/*checkout*"
  - "supabase/functions/**/stripe*"
---

# Stripe Standards

## CRITICAL: Maximum Testing Priority
Stripe handles REAL MONEY. All Stripe-related code requires maximum testing priority.

Bugs can cause:
- Financial loss
- Fraud exposure
- Chargebacks
- Legal issues

## Mandatory Tests
Every Stripe integration MUST include tests for:
1. **Webhook signature verification** - Prevent spoofing
2. **Replay attack prevention** - Idempotency keys
3. **Amount verification** - Stripe amount === DB amount
4. **Idempotency** - Safe retries

## CLI Commands
```bash
# Forward webhooks to local
stripe listen --forward-to localhost:54321/functions/v1/stripe-webhook

# Test webhook events
stripe trigger payment_intent.succeeded

# View API logs
stripe logs tail
```

## Connect: Charge Model

**Regla:** Al usar Stripe Connect con `application_fee_amount`, NO combinar `on_behalf_of` + `transfer_data.destination` apuntando a la misma cuenta. Usar **pure destination charge**:

```ts
// GOOD — pure destination charge
payment_intent_data: {
  application_fee_amount: Math.round(fee * 100), // plataforma se queda con esto
  transfer_data: { destination: sellerStripeAccountId }, // neto va al seller
}
// Transfer muestra $8 neto → claro y auditable

// BAD — mismo resultado económico pero dashboard confuso
payment_intent_data: {
  on_behalf_of: sellerStripeAccountId,   // misma cuenta que destination
  application_fee_amount: Math.round(fee * 100),
  transfer_data: { destination: sellerStripeAccountId },
}
// Transfer muestra $10 bruto + $2 fee separado del balance del seller
```

## Project-Specific References
See project `.claude/rules/stripe-project.md` for account IDs and documentation paths.
