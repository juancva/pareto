# Trigger Naming

Name triggers by their purpose. A consistent naming taxonomy makes triggers discoverable and self-documenting.

## Naming Patterns

| Prefix | Purpose | Example |
|--------|---------|---------|
| `set_{table}_{field}` | Audit field automation | `set_orders_updated_at` |
| `sync_{data}_to_{destination}` | Data synchronization | `sync_profile_to_cache` |
| `validate_{constraint}` | Business rule validation | `validate_status_transition` |
| `enforce_{policy}` | Policy enforcement | `enforce_max_active_sessions` |
| `broadcast_{table}_{change}` | Realtime broadcast | `broadcast_messages_insert` |

## Trigger Taxonomy (5 Types)

1. **Audit** -- Auto-set `created_by`, `updated_at`, etc. Fire on every table.
2. **Data Sync** -- Denormalize or replicate data across tables.
3. **Validation** -- Enforce business rules that CHECK constraints can't express.
4. **Rate Limiting** -- Enforce usage caps (max rows, frequency limits).
5. **Broadcast** -- Push changes to Supabase Realtime channels.

## BAD

```sql
-- Meaningless name — what does it do?
CREATE TRIGGER trg1 BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_stuff();

-- Generic prefix — no taxonomy
CREATE TRIGGER orders_trigger AFTER INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION handle_orders();
```

## GOOD

```sql
-- Audit: clear what field is being set
CREATE TRIGGER set_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Sync: clear source and destination
CREATE TRIGGER sync_profile_to_search_index
  AFTER UPDATE ON profiles
  FOR EACH ROW
  WHEN (OLD.display_name IS DISTINCT FROM NEW.display_name)
  EXECUTE FUNCTION sync_profile_search();

-- Broadcast: clear table and event type
CREATE TRIGGER broadcast_messages_insert
  AFTER INSERT ON messages
  FOR EACH ROW EXECUTE FUNCTION broadcast_table_change();
```

## Performance

Use `WHEN` clauses to skip unnecessary executions on UPDATE triggers:

```sql
-- Only fires when status actually changes
CREATE TRIGGER validate_status_transition
  BEFORE UPDATE ON orders
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION validate_order_status();
```

## Rules

- One function per trigger purpose -- reuse the same function across tables (e.g., `update_updated_at()` on every table)
- Prefer `FOR EACH STATEMENT` over `FOR EACH ROW` when the function doesn't need access to `OLD`/`NEW` (bulk operations)
- Always add `WHEN (OLD.field IS DISTINCT FROM NEW.field)` on UPDATE triggers that only care about specific column changes
- Trigger name = `{prefix}_{table}_{detail}` -- never generic names like `trg1` or `orders_trigger`
- Document the trigger taxonomy in the migration file header when adding a new trigger type
- Cross-references: `database/audit-fields` (audit triggers), `database/naming-data-model` (table naming)
