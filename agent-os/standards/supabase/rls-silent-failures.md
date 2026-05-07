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

## Null-Safe Error Access After RLS Check

When logging the error after a `.select('id').single()` check, the `error` object may be `null` (RLS blocked the row, so `data` is null but `error` is also null). Use optional chaining:

```ts
// BAD: crashes if error is null (RLS blocked, no DB error)
logError("storage.delete", error.message, { fileId });

// GOOD: null-safe access
logError("storage.delete", error?.message ?? "RLS blocked or row not found", { fileId });
```

## Testing this standard (pgTAP)

The 200 + 0 rows behavior cannot be proved with a Vitest assertion that just checks
`error === null` (it always is). Two layers complement each other:

| Layer | Asserts |
|-------|---------|
| Vitest + anon client | The hook surfaces the failure to the user (throws, toasts, no-op UX) when `data` is null. |
| pgTAP + supabase-test-helpers | The DB itself filters the row, no matter what the client does. |

```sql
-- supabase/tests/resources-silent-failure.test.sql
begin;
select plan(2);

select tests.create_supabase_user('owner@test.com');
select tests.create_supabase_user('viewer@test.com');

-- Owner creates a row (setup)
select tests.authenticate_as('owner@test.com');
insert into resources (id, owner_id, title)
  values ('00000000-0000-0000-0000-000000000001',
          tests.get_supabase_uid('owner@test.com'),
          'original');

-- Viewer attempts UPDATE: lives_ok (no error), then value check proves filter ran
select tests.authenticate_as('viewer@test.com');
select lives_ok(
  $$ update resources set title = 'hijacked'
     where id = '00000000-0000-0000-0000-000000000001' $$,
  'UPDATE silently filtered (PostgREST 200 + 0 rows behavior)'
);

select is(
  (select title from resources where id = '00000000-0000-0000-0000-000000000001'),
  'original',
  'UPDATE policy filtered the row, original value preserved'
);

select * from finish();
rollback;
```

If `lives_ok` fails with `42501`, the UPDATE policy is using `WITH CHECK` instead of `USING`
(or vice versa) and is rejecting at SQL level. That is a different policy-design bug that
`supabase/rls-pragmatic` covers. The two test shapes (throws_ok vs lives_ok + value check)
let you tell them apart.

For a paired INSERT/UPDATE parity example (the privilege-escalation guard), see
`supabase/rls-pragmatic` "Testing this standard".

## Rules

- Always append `.select('id').single()` to `.update()` and `.delete()` calls
- Check BOTH `error` and `!data` (either can indicate failure)
- Use `error?.message` (not `error.message`) when logging after the check (error may be null when RLS blocks)
- In RPC functions, use `FOUND` variable after DML to detect 0-row operations
- For per-policy proofs, use pgTAP `lives_ok()` plus a value/count check, not just `error === null`
- See also: `rls-pragmatic` for policy design, `response-envelope` for error propagation, `global/testing-strategy` for pgTAP setup and helpers
