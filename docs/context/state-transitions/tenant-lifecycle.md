---
TITLE: Organization Lifecycle
AI_CONTEXT: Load when implementing organization provisioning, suspension, or archival.
DEPENDENCIES:
  - ../domain-rules/multi-tenant-rules.md
TECH: [domain]
STATUS: not-implemented
---

# Organization Lifecycle

Not implemented yet. Document here when organization provisioning is built.

## Expected States

```
provisioning --> active --> suspended --> archived
```

## What to Document

- All valid states and their meaning
- Valid transitions and who can trigger them
- Provisioning: what resources are created for a new organization
- Suspension: what access is revoked, data retention
- Archival: data cleanup, export before deletion
- ASCII state diagram with guards

## Related Standards

- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
