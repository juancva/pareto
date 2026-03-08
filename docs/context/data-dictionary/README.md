---
ID: CTX-DATA-001
TITLE: Data Dictionary
AI_CONTEXT: Load when creating new tables, RPCs, or modifying the data model.
DEPENDENCIES: []
STATUS: not-implemented
---

# Data Dictionary

No custom tables exist yet. Authentication uses Supabase's built-in `auth.users` table.

## Tables

None yet. When adding the first table, follow:
- `agent-os/standards/database/naming-data-model.md` (plural snake_case, field conventions)
- `agent-os/standards/database/audit-fields.md` (created_at/by, updated_at/by, deleted_at/by)

## Database Functions (RPC)

None yet. See `architecture/technical-inventory/db-functions.md`.

## Triggers

None yet. See `architecture/technical-inventory/triggers.md`.

## RLS Policies

None yet. See `agent-os/standards/supabase/rls-pragmatic.md`.

## Related Standards

- See `agent-os/standards/database/naming-data-model.md`
- See `agent-os/standards/database/audit-fields.md`
- See `agent-os/standards/supabase/rls-pragmatic.md`
