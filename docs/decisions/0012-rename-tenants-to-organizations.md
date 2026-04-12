---
ID: ADR-0012
TITLE: Rename tenants to organizations
AI_CONTEXT: Load when discussing multi-tenant naming, organization tables, or tenant_id references
DEPENDENCIES:
  - 0003-multi-tenant-in-phase-one.md
  - 0011-rls-strategy.md
---

# 0012. Rename tenants to organizations

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

Blueprint's core tables used "tenants" for the multi-tenant table. "Tenant" is infrastructure jargon (database/backend term) that rarely appears in user-facing UIs or modern SaaS APIs. Industry leaders in 2026 (Clerk, WorkOS, Auth0, Stripe) all use "organizations" for the same concept.

A boilerplate should use terminology that forked projects can expose directly in the UI without renaming, and that aligns with the SDKs teams are most likely to integrate.

## Considered Options

- **Keep `tenants`** — established term in multi-tenant literature, no migration needed
- **Rename to `organizations`** — matches modern SaaS SDKs and user-facing terminology
- **Rename to `workspaces`** — used by Slack, Notion, but less universal than "organizations"

## Decision

**Rename `tenants` table to `organizations`** and all `tenant_id` foreign keys to `organization_id` across the entire schema.

## Consequences

- All migrations, RLS policies, RPCs, TypeScript hooks, and documentation updated
- Future forked projects use familiar, user-facing terminology
- Aligns with Clerk/WorkOS/Stripe SDKs, reducing friction when integrating
- Helper functions renamed: `get_my_tenant_id()` becomes `get_my_organization_id()`
- ADR-0003 and ADR-0011 remain valid in intent; this ADR supersedes their naming only
