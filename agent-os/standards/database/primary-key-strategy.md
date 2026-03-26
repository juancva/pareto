# Primary Key Strategy

UUID by default. Bigint only for internal append-only tables.

## Default: UUID

```sql
-- GOOD: all business tables and API-exposed tables
id uuid PRIMARY KEY DEFAULT gen_random_uuid()
```

Why: globally unique, safe for distributed systems, no information leakage (sequential IDs reveal volume and timing).

## Exception: Bigint Identity

```sql
-- GOOD: internal append-only tables (logs, events)
id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY
```

Only when ALL three criteria are met:
1. **Never exposed via API** (no client ever reads or references this ID)
2. **No FK references** (no other table points to this ID)
3. **High-volume append-only** (write-heavy, never updated or deleted)

Why: sequential bigint is more storage-efficient (8 bytes vs 16), faster for B-tree inserts (no random page splits), and supports efficient time-range scans via index on the natural ordering.

## BAD

```sql
-- BAD: bigint on a business table exposed via API
CREATE TABLE orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ...
);
-- Leaks volume info, breaks distributed ID generation, fragile FK chains

-- BAD: UUID on a high-volume internal log table
CREATE TABLE system_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ...
);
-- Wastes 8 bytes per row, random inserts fragment the index, no benefit from UUID features
```

## Historical Note

The shipped P1 logging tables (`audit_logs`, `analytics_events`, `integration_logs`) use UUID because they were created before this convention was formalized. This is not a bug and does not need migration. Future append-only tables should follow the bigint rule.

## Rules

- Default to `uuid PRIMARY KEY DEFAULT gen_random_uuid()` for all new tables
- Use `bigint GENERATED ALWAYS AS IDENTITY` only when all three criteria above are met
- Document the reason with a `COMMENT ON COLUMN` in the migration when using bigint
- Never use `serial` or `bigserial` (use `GENERATED ALWAYS AS IDENTITY` instead)
- See also: `database/column-type-decisions` for other column type conventions
