---
TITLE: Multi-Organization Rules
AI_CONTEXT: Load when implementing organization isolation, switching, or scoped queries.
DEPENDENCIES:
  - ./roles-permissions.md
TECH: [domain]
STATUS: active
---

# Multi-Organization Rules

## Isolation Strategy

Shared database with Row Level Security (RLS). All organization-scoped tables use `organization_id` column filtered by `get_my_organization_id()` helper.

## Organization-Scoped Tables

| Table | Scoping | Notes |
|-------|---------|-------|
| `organizations` | Self (PK) | Users see only their own org |
| `profiles` | `organization_id` FK | Users see own profile + same-org profiles; `app_role` and `org_role` columns replace the dropped `roles`/`user_roles` tables |
| `app_settings` | Global (no org scope) | All authenticated users can read |

## RLS Helper

`get_my_organization_id()` — reads `profiles.organization_id` for `auth.uid()`. Used in every org-scoped SELECT/INSERT/UPDATE/DELETE policy.

## Pending Features

- Organization switching (users belonging to multiple orgs)
- Organization creation flow (provisioning)
- Cross-organization access (support/admin viewing other orgs)
- Organization suspension and archival

## Related Standards

- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
- See `docs/database/supabase-foundation.md` for full RLS policy details
