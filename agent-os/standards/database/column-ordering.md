# Column Ordering

Columns follow a fixed group order: PK → foreign keys → required → optional → audit fields.

## Group Order

```sql
-- BAD: audit fields mixed with domain columns
CREATE TABLE listings (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  title text NOT NULL,
  tenant_id uuid REFERENCES tenants(id),
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  description text
);

-- GOOD: grouped by role, readable top-to-bottom
CREATE TABLE listings (
  -- 1. Primary key
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- 2. Foreign keys
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  owner_id uuid NOT NULL REFERENCES auth.users(id),
  -- 3. Required domain fields
  title text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  is_active boolean NOT NULL DEFAULT true,
  -- 4. Optional domain fields
  description text,
  cover_image_url text,
  published_at timestamptz,
  -- 5. Audit fields (always last)
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id)
);
```

## Within Each Group

Order by **relevance/dependency**, not alphabetically:
- FK that scopes the row first (`tenant_id` before `category_id`)
- Fields that identify the record before fields that describe it
- Alphabetical is acceptable for wide tables (10+ domain columns) if the team prefers

## ALTER TABLE Limitations

PostgreSQL cannot reorder columns after creation. New columns via `ALTER TABLE ADD COLUMN` always append to the end.

- **During active development:** recreate table with correct order if audit fields get buried
- **In production:** accept the append — column order is cosmetic, code uses names not positions
- **Prevention:** get the order right in `CREATE TABLE` migrations

## Column Tetris (Performance Note)

For tables expected to exceed 1M rows with frequent sequential scans, consider storage-optimal order within each group:

```
8-byte (BIGINT, TIMESTAMPTZ) → 4-byte (INTEGER, DATE) → 2-byte (SMALLINT) → 1-byte (BOOLEAN) → variable (TEXT, JSONB)
```

This reduces alignment padding (measured: 14-20% storage reduction). Not a day-1 concern — apply when profiling shows it matters.

## Rules

- **Group order is mandatory:** PK → FKs → required → optional → audit fields
- **Audit fields are always last** — see `audit-fields`
- **Within groups:** relevance order (default) or alphabetical (opt-in for wide tables)
- **New tables:** get the order right in `CREATE TABLE`
- **Existing tables:** don't recreate in production just for cosmetic ordering
- **Column tetris:** only for high-volume tables after profiling — see `indexes-optimization-pragmatic`
- See also: `naming-data-model` for field naming conventions
- See also: `audit-fields` for the 6 required audit columns
