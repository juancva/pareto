# RPC-first Data Access

Public/user-facing data access goes through Postgres RPC functions.
Direct table queries (`supabase.from()`) only for admin/internal with RLS.

> For simple CRUD in early prototypes, direct table access with RLS is acceptable. Graduate to RPC as queries involve joins, filters, or business logic.

## Decision Matrix

| Context                | Method               | Why                            |
| ---------------------- | -------------------- | ------------------------------ |
| Public catalog, search | `supabase.rpc()`     | Encapsulate logic, hide schema |
| User purchases, cart   | `supabase.rpc()`     | Server validates ownership     |
| Admin CRUD (with RLS)  | `supabase.from()`    | RLS enforces admin role        |
| Realtime subscriptions | `supabase.channel()` | Realtime requires table access |

## Pattern

```ts
// GOOD: RPC for public data
const { data, error } = await supabase.rpc("get_published_products", {
  p_search: search,
  p_page: page,
  p_page_size: pageSize,
});

// OK: Direct query for admin (RLS enforces role)
const { data, error } = await supabase
  .from("resources")
  .select("*")
  .is("deleted_at", null)
  .order("created_at", { ascending: false });
```

## Rules

- RPC function names: `verb_noun` (e.g., `get_published_products`, `create_purchase`)
- RPC params: prefix with `p_` (e.g., `p_user_id`, `p_search`)
- RPC functions use `SECURITY DEFINER` only when bypassing RLS is necessary
- Default to `SECURITY INVOKER` (respects caller's RLS)
- Never expose table structure to unauthenticated users

## Documented Exceptions

| Context                    | Method                        | Why                                                                                                                                                                          |
| -------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage SDK operations     | `supabase.storage.from()`     | Storage API has no RPC equivalent; signed URLs, uploads, and deletions require the SDK client. Server Actions validate auth and business rules before issuing Storage calls. |
| `user_files` tracking rows | `supabase.from('user_files')` | Simple owner-only CRUD with RLS. No joins, no business logic beyond ownership. Wrapping in RPC adds indirection with no security benefit since RLS enforces access.          |

## Anti-patterns

```ts
// BAD: direct table access for public data
const { data } = await supabase
  .from("products")
  .select("*, categories(*), reviews(*)")
  .eq("status", "published");
// Exposes schema, joins leak column names, no server-side logic

// GOOD: RPC encapsulates everything
const { data } = await supabase.rpc("get_published_products");
```
