# Column Ordering

Columns follow semantic grouping: PK, identity, relationships with context, status, optional, lifecycle, audit fields last.

## Semantic Group Order

```sql
-- BAD: audit fields mixed with domain columns, FKs isolated from context
CREATE TABLE listings (
  id uuid PRIMARY KEY,
  tenant_id uuid REFERENCES tenants(id),
  owner_id uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  title text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  description text
);

-- GOOD: semantic groups, readable top-to-bottom
CREATE TABLE listings (
  -- 1. Primary key
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- 2. Identity (what the entity IS)
  title text NOT NULL,
  -- 3. Relationships + context (FKs with their domain fields)
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  owner_id uuid NOT NULL REFERENCES auth.users(id),
  category text NOT NULL DEFAULT 'general',
  -- 4. Status / flags
  status text NOT NULL DEFAULT 'draft',
  is_active boolean NOT NULL DEFAULT true,
  -- 5. Optional domain fields
  description text,
  cover_image_url text,
  -- 6. Lifecycle (domain-specific timestamps)
  published_at timestamptz,
  -- 7. Audit fields (always last)
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id)
);
```

## Group Definitions

| #   | Group                       | Contains                               | Example                                           |
| --- | --------------------------- | -------------------------------------- | ------------------------------------------------- |
| 1   | **PK**                      | Primary key (may also be a FK)         | `id uuid PRIMARY KEY REFERENCES auth.users(id)`   |
| 2   | **Identity**                | What the entity IS: name, email, title | `email`, `first_name`, `title`                    |
| 3   | **Relationships + context** | FKs with their related domain fields   | `organization_id` + `org_role` together           |
| 4   | **Status / flags**          | Booleans, status columns               | `is_active`, `status`                             |
| 5   | **Optional**                | Nullable domain fields                 | `avatar_url`, `description`                       |
| 6   | **Lifecycle**               | Domain-specific timestamps (not audit) | `published_at`, `deactivated_at`                  |
| 7   | **Audit**                   | Standard 6 audit columns               | `created_at/by`, `updated_at/by`, `deleted_at/by` |

FKs are NOT a separate group. They belong with their semantic context: `organization_id` goes in "Relationships", `deactivated_by` goes in "Lifecycle", `created_by` goes in "Audit".

## Within Each Group

Order by **relevance/dependency**, not alphabetically:

- FK that scopes the row first (`tenant_id` before `category_id`)
- Fields that identify the record before fields that describe it
- Alphabetical is acceptable for wide tables (10+ domain columns) if the team prefers

## ALTER TABLE Limitations

PostgreSQL cannot reorder columns after creation. New columns via `ALTER TABLE ADD COLUMN` always append to the end.

- **During active development (no production data):** edit the original `CREATE TABLE` migration and reset
- **In production:** accept the append. Column order is cosmetic; code uses names not positions
- **Prevention:** get the order right in `CREATE TABLE` migrations
- **Squash-to-main:** when squashing migrations before release, consolidate column order

## Column Tetris (Performance Note)

For tables expected to exceed 1M rows with frequent sequential scans, consider storage-optimal order within each group:

```
8-byte (BIGINT, TIMESTAMPTZ) > 4-byte (INTEGER, DATE) > 2-byte (SMALLINT) > 1-byte (BOOLEAN) > variable (TEXT, JSONB)
```

This reduces alignment padding (measured: 14-20% storage reduction). Not a day-1 concern; apply when profiling shows it matters.

## Rules

- **Semantic grouping is mandatory:** PK, identity, relationships+context, status, optional, lifecycle, audit
- **Audit fields are always last** (the only rigid rule); see `audit-fields`
- **FKs go with their context,** not in a separate group
- **Within groups:** relevance order (default) or alphabetical (opt-in for wide tables)
- **New tables:** get the order right in `CREATE TABLE`
- **Existing tables in production:** don't recreate just for cosmetic ordering
- **Column tetris:** only for high-volume tables after profiling; see `indexes-optimization-pragmatic`
- See also: `naming-data-model` for field naming conventions
- See also: `audit-fields` for the 6 required audit columns
