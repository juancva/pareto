---
TITLE: Multi-Tenant
AI_CONTEXT: Load when implementing tenant isolation, switching, or scoped queries.
DEPENDENCIES:
  - ../../context/domain-rules/multi-tenant-rules.md
  - ../../context/state-transitions/tenant-lifecycle.md
TECH:
  - supabase
  - nextjs
STATUS: not-implemented
---

# Multi-Tenant

Not implemented yet. Document here when multi-tenancy is built.

## What to Document

- Tenant isolation: RLS policies, tenant_id column pattern
- Tenant switching: UI selector, session context update
- Tenant-scoped queries: helper functions, RPC patterns
- Onboarding: new tenant creation flow, initial data setup
- Cross-tenant admin: super admin viewing other tenants

## Related Standards

- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
