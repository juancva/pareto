# RLS Silent Failures: UPDATE/DELETE Return 200 with 0 Rows

PostgREST returns HTTP 200 with 0 rows affected when RLS blocks an UPDATE or DELETE.
No error is thrown — the operation silently does nothing.

## The Problem

```ts
// BAD: silent failure — error is null even when RLS blocked the update
const { error } = await supabase
  .from('resources')
  .update({ title: 'New Title' })
  .eq('id', resourceId);

if (error) handleError(error); // Never fires — RLS returns 200
// User sees "success" but nothing changed

// GOOD: detect 0-row update
const { data, error } = await supabase
  .from('resources')
  .update({ title: 'New Title' })
  .eq('id', resourceId)
  .select('id')
  .single();

if (error || !data) {
  // RLS blocked or row doesn't exist
  throw new Error('Update failed — insufficient permissions or record not found');
}
```

## Same Pattern for DELETE

```ts
// BAD: silent no-op
const { error } = await supabase
  .from('resources')
  .delete()
  .eq('id', resourceId);

// GOOD: verify deletion happened
const { data, error } = await supabase
  .from('resources')
  .delete()
  .eq('id', resourceId)
  .select('id')
  .single();

if (error || !data) {
  throw new Error('Delete failed — insufficient permissions or record not found');
}
```

## Why This Happens

PostgREST applies RLS as a WHERE clause. When RLS blocks:
- The WHERE clause filters out the row
- UPDATE/DELETE affects 0 rows
- HTTP 200 is returned (not an error — the query ran fine, just matched nothing)

This is by design in PostgreSQL — it's the same behavior as `UPDATE ... WHERE false`.

## Rules

- Always append `.select('id').single()` to `.update()` and `.delete()` calls
- Check BOTH `error` and `!data` — either can indicate failure
- In RPC functions, use `FOUND` variable after DML to detect 0-row operations
- See also: `rls-pragmatic` for policy design, `response-envelope` for error propagation
