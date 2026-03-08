# Audit Fields

Every table includes audit columns by default.
Ask the user before omitting them.

## Required Columns

```sql
created_at  timestamptz  NOT NULL DEFAULT now()
created_by  uuid         REFERENCES auth.users(id)
updated_at  timestamptz  NOT NULL DEFAULT now()
updated_by  uuid         REFERENCES auth.users(id)
deleted_at  timestamptz  DEFAULT NULL
deleted_by  uuid         REFERENCES auth.users(id)
```

## Auto-update Trigger

```sql
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to every table
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON {table_name}
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

## Rules

- Add to ALL tables by default
- AI agent must recommend to user if a table should skip them
- `deleted_at` + `deleted_by` enable soft deletes (see soft-deletes standard)
- Lookup/enum tables may skip `deleted_at/by` if they are never deleted
- Junction tables: include `created_at`, `deleted_at`, `deleted_by` (skip updated)
