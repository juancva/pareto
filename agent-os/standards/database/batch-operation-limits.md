# Batch Operation Limits

Cap DELETE/INSERT at 2000 rows per batch.
Cap `.in()` queries at 100 items. Follow FK deletion order.

## Limits

| Operation | Max per batch | Why |
|-----------|--------------|-----|
| DELETE/INSERT | 2000 rows | Prevents timeouts and lock contention |
| `.in()` filter | 100 items | URL length limit causes 400 errors above this |
| `SELECT *` | Never in production | Select only needed columns |

## Batch Delete Pattern

```ts
// BAD: delete all at once (timeout on large tables)
await supabase.from('resources').delete().eq('account_id', accountId);

// GOOD: batch in chunks of 2000
const { data: ids } = await supabase
  .from('resources')
  .select('id')
  .eq('account_id', accountId)
  .limit(2000);

while (ids?.length) {
  await supabase.from('resources')
    .delete()
    .in('id', ids.map(r => r.id));
  // fetch next batch...
}
```

## FK Deletion Order

Always delete children before parents, junction tables first:

```
1. Junction tables (resource_practice_areas, resource_icd11_codes)
2. Child records (resource_files, cart_items)
3. Parent records (resources)
4. auth.users ALWAYS last
```

## Rules

- Clear nullable FKs (e.g., `revoked_by`) before deleting referenced rows
- Avoid N+1: use joins in RPC functions, not multiple round-trips
