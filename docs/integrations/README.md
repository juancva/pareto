---
TITLE: External Integrations
AI_CONTEXT: Load when connecting to third-party APIs or external systems.
DEPENDENCIES: []
TECH: [domain]
STATUS: not-implemented
---

# External Integrations

No external integrations exist yet beyond Supabase itself.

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
