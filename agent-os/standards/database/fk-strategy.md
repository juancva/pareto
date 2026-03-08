# Foreign Key Strategy

Every FK needs an explicit ON DELETE decision. Document the choice in the migration.

## Decision Table

| Relationship | ON DELETE | Why |
|-------------|-----------|-----|
| Junction tables (many-to-many) | CASCADE | Record meaningless without parent |
| Files/attachments | CASCADE | File meaningless without parent |
| Versions/history | CASCADE | History meaningless without parent |
| Financial records (purchases, invoices) | RESTRICT | Must preserve for audit/legal |
| Audit fields (created_by, updated_by) | SET NULL | Keep record, lose actor reference |
| Comments, reviews | SET NULL or RESTRICT | Depends on business rule |

## Soft Delete + CASCADE Warning

PostgreSQL CASCADE only fires on hard DELETE, NOT on soft delete (`UPDATE deleted_at`).
You need explicit cascade triggers:

```sql
CREATE FUNCTION cascade_soft_delete_resources()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE resource_files
  SET deleted_at = NEW.deleted_at, deleted_by = NEW.deleted_by
  WHERE resource_id = NEW.id AND deleted_at IS NULL;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER soft_delete_cascade
  AFTER UPDATE OF deleted_at ON resources
  FOR EACH ROW
  WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION cascade_soft_delete_resources();
```

## Rules

- Every FK column must have an explicit `ON DELETE` clause
- Never leave FK without specifying behavior (Postgres defaults to RESTRICT)
- Document the reasoning in the migration file
- Soft-delete cascades require explicit triggers
