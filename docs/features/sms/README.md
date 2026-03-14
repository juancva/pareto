---
TITLE: SMS
AI_CONTEXT: Load when implementing SMS notifications or verification.
DEPENDENCIES:
  - ../../infrastructure/sms-provider/README.md
TECH:
  - twilio
  - nextjs
STATUS: not-implemented
---

# SMS

Not implemented yet. Document here when SMS is built.

## What to Document

- Provider config: Twilio/Vonage/MessageBird setup
- Templates: message templates, variable injection
- Delivery tracking: status callbacks, failed delivery handling
- Rate limits: per-user, per-tenant throttling
- Phone number validation: format, country codes

## Related Standards

- See `agent-os/standards/integrations/transactional-email.md` (similar patterns apply)
