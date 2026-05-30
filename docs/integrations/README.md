---
TITLE: External Integrations
AI_CONTEXT: Load when connecting to third-party APIs or external systems. Lists every integration this template ships with and points to its SSoT doc.
DEPENDENCIES:
  - ./email-resend.md
  - ./setup-providers.md
  - ../operations-sop/email-resend-setup.md
TECH: [domain]
STATUS: implemented
---

# External Integrations

Inventory of third-party providers this template ships pre-wired. Each entry links to the SSoT doc with limits, restrictions, and fork-time AI guidance.

| Provider | Purpose | Status | SSoT |
|---|---|---|---|
| Supabase | Auth + DB + Storage + Realtime | shipped | (see `docs/architecture/supabase-foundation.md` and `docs/features/auth/`) |
| Resend | Welcome email + optional GoTrue auth emails (signup/recovery/email-change) | shipped | [`./email-resend.md`](./email-resend.md) (limits, restrictions, fork-time AI playbook), setup walkthrough in [`../operations-sop/email-resend-setup.md`](../operations-sop/email-resend-setup.md) |
| Vercel | Hosting + DNS for the verified email domain | shipped | [`./setup-providers.md`](./setup-providers.md) |

## When to Add Integration Docs

Create a subfolder here when connecting to external APIs such as:
- Payment gateways (beyond Stripe)
- CRM systems (HubSpot, Salesforce)
- Analytics platforms (Mixpanel, Amplitude)
- No-code bridges (Zapier, Make)
- Maps/geolocation (Google Maps)
- Social media APIs

## File Structure

```
integrations/
├── <provider-name>/
│   └── README.md    -- provider config, API contract, auth, error handling
```
