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

## Trigger Gotcha: Profile Creation from auth.users

When creating a trigger on `auth.users` to auto-create a `profiles` row, audit fields MUST be included or the trigger fails silently with "Database error creating new user".

```sql
-- BAD: missing audit fields — trigger fails, user signup breaks
CREATE FUNCTION handle_new_user() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_temp, pg_catalog, public;

-- GOOD: include created_by/updated_by (use the new user's ID)
CREATE FUNCTION handle_new_user() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email, created_by, updated_by)
  VALUES (NEW.id, NEW.email, NEW.id, NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_temp, pg_catalog, public;
```

## Avatar & Email Sync Trigger Gotcha

When syncing `auth.users` changes to `profiles`, use `user_id` (FK to auth.users), NOT `id` (profiles PK).

```sql
-- BAD: profiles.id is its own UUID PK, won't match auth.users.id
UPDATE public.profiles SET avatar_url = NEW.raw_user_meta_data->>'avatar_url'
WHERE id = NEW.id;  -- WRONG column!

-- GOOD: user_id is the FK to auth.users.id
UPDATE public.profiles SET avatar_url = NEW.raw_user_meta_data->>'avatar_url'
WHERE user_id = NEW.id;
```

## Rules

- Add to ALL tables by default
- AI agent must recommend to user if a table should skip them
- `deleted_at` + `deleted_by` enable soft deletes (see soft-deletes standard)
- Lookup/enum tables may skip `deleted_at/by` if they are never deleted
- Junction tables: include `created_at`, `deleted_at`, `deleted_by` (skip updated)
- **Triggers that INSERT into tables with audit fields MUST populate `created_by`/`updated_by`** — omitting them causes silent failures
- **Sync triggers from auth.users**: always use `user_id` column (FK), never `id` (PK)
