---
TITLE: Event Logging
AI_CONTEXT: Load when implementing audit trails or system event tracking.
DEPENDENCIES:
  - ../../architecture/technical-inventory/triggers.md
TECH:
  - supabase
  - nextjs
STATUS: not-implemented
---

# Event Logging

Not implemented yet. Document here when event logging is built.

## What to Document

- Event tables: schema, partitioning, indexes
- What events to track: auth, CRUD, payments, admin actions, errors
- Audit trail: who did what, when, with what data (before/after)
- Retention policy: how long events are kept, archival strategy
- Query patterns: common queries for debugging and analytics
- Event-driven side effects: triggers or listeners reacting to events

## Related Standards

- See `agent-os/standards/database/event-logging.md`
