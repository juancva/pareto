# Features Backlog

These directories contain documentation for features that are **not yet implemented** in the template.
They are preserved here as a starting point for fork developers who want to implement them.

## Available feature stubs

| Feature | Directory | Notes |
|---------|-----------|-------|
| Stripe / Payments | stripe/ | Subscription billing, webhooks, customer portal |
| AI / LLM | ai/ | Provider abstractions, embeddings, prompt templates |
| Export & Reports | export-reports/ | Async jobs, PDF/CSV/XLSX generation |
| SMS | sms/ | Twilio/SMS provider integration |

## Context stubs

| Topic | File | Notes |
|-------|------|-------|
| Commerce rules | context/commerce-rules.md | Pricing, discounts, checkout rules |
| Subscription lifecycle | context/subscription-lifecycle.md | Stripe subscription state machine |

## How to use these stubs

1. Copy the relevant directory back to `docs/features/`
2. Follow the implementation notes in each file
3. Add corresponding code following the patterns in the template
