# Soft Deletes

Never hard-delete records. Set `deleted_at` timestamp instead.
All queries must filter `deleted_at IS NULL` for active records.

## Schema Pattern

```sql
-- Every table with deletable records
ALTER TABLE resources ADD COLUMN deleted_at timestamptz DEFAULT NULL;
ALTER TABLE resources ADD COLUMN deleted_by uuid REFERENCES auth.users(id);
ALTER TABLE resources ADD COLUMN deleted_reason text DEFAULT NULL;
```

## Query Pattern

```ts
// Always filter active records
const { data } = await supabase
  .from('resources')
  .select('*')
  .is('deleted_at', null);  // mandatory

// Soft delete
const { error } = await supabase
  .from('resources')
  .update({
    deleted_at: new Date().toISOString(),
    deleted_by: userId,
    deleted_reason: 'User requested deletion',  // optional but recommended
  })
  .eq('id', resourceId);
```

## Hard Delete (Super Admin Only)

Hard deletes are **never** performed by the application. Only a super admin with explicit human authorization (in a chat/thread/session with AI) can execute a hard delete.

```sql
-- ONLY via super admin RPC, NEVER from the app directly
-- Requires human confirmation before execution
DELETE FROM resources WHERE id = $1;
```

- Hard delete requires explicit human authorization in the current session
- AI agents must confirm with the user before executing any hard delete
- Log the hard delete in `audit_log` before execution (who, what, why)

## Rules

- `deleted_at`: timestamptz, nullable, default NULL
- `deleted_by`: uuid FK to auth.users, nullable
- `deleted_reason`: text, nullable — document why the record was deleted
- Active records: `WHERE deleted_at IS NULL`
- RLS policies should include `deleted_at IS NULL` for non-admin roles
- Junction tables (many-to-many) also use soft deletes
- Admin can query deleted records for audit purposes

## Exceptions: When Hard Delete is Appropriate

- **Ephemeral data**: session tokens, OTP codes, temporary upload chunks
- **GDPR hard-delete**: after the soft-delete retention period (30-90 days), PII must be permanently removed
- **Test/seed data cleanup**: during development only

## Deactivation vs Deletion

| Action | Column | Meaning |
|--------|--------|---------|
| Deactivate | `deactivated_at` | Temporarily hidden, can reactivate |
| Delete | `deleted_at` | Permanently removed from user view |

- `is_active` is computed: `deactivated_at IS NULL`
- Never use a boolean `is_active` column
