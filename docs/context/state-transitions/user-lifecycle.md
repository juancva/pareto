---
ID: CTX-STATE-001
TITLE: User Lifecycle
AI_CONTEXT: Load when modifying user status, deactivation, or suspension flows.
DEPENDENCIES:
  - ../domain-rules/roles-permissions.md
STATUS: not-implemented
---

# User Lifecycle

Not implemented yet. Document here when user status management is built.

## Expected States

```
invited --> active --> suspended --> deactivated --> deleted
```

## What to Document

- All valid states and their meaning
- Valid transitions (which state can go to which)
- Guards: what validates each transition (permissions, conditions)
- Who can trigger each transition (user, admin, system)
- Side effects: what happens on each transition (emails, revoke sessions, cleanup)
- ASCII state diagram with guards

## Related Standards

- See `agent-os/standards/supabase/auth-flow.md`
