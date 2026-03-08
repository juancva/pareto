---
ID: CTX-TENANT-001
TITLE: Multi-Tenant Rules
AI_CONTEXT: Load when implementing tenant isolation, switching, or scoped queries.
DEPENDENCIES:
  - ./roles-permissions.md
STATUS: not-implemented
---

# Multi-Tenant Rules

Not implemented yet. Document here when multi-tenancy is built.

## What to Document

- Tenant isolation strategy (shared DB with RLS vs schema-per-tenant)
- Data partitioning: which tables are tenant-scoped
- Tenant switching: how users switch between tenants
- Tenant-scoped queries: helper functions or RLS patterns
- Onboarding: tenant creation flow
- Cross-tenant access: admin/support viewing other tenants

## Related Standards

- See `agent-os/standards/supabase/rls-pragmatic.md`
