---
ID: CTX-STATE-003
TITLE: Tenant Lifecycle
AI_CONTEXT: Load when implementing tenant provisioning, suspension, or archival.
DEPENDENCIES:
  - ../domain-rules/multi-tenant-rules.md
STATUS: not-implemented
---

# Tenant Lifecycle

Not implemented yet. Document here when multi-tenant provisioning is built.

## Expected States

```
provisioning --> active --> suspended --> archived
```

## What to Document

- All valid states and their meaning
- Valid transitions and who can trigger them
- Provisioning: what resources are created for a new tenant
- Suspension: what access is revoked, data retention
- Archival: data cleanup, export before deletion
- ASCII state diagram with guards

## Related Standards

- See `agent-os/standards/supabase/rls-pragmatic.md`
