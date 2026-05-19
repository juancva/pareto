# Response Envelope: Consistent API Responses

Every RPC function and Edge Function returns the same structure.

> **Analogía:** Como un sobre de correo — siempre tiene remitente, destinatario y contenido en el mismo formato. No importa qué haya adentro, el sobre siempre se lee igual.

## Standard Format

```ts
// Success
{ data: { ... }, error: null }

// Error
{ data: null, error: { code: "DOMAIN_001", message: "Human-readable description" } }

// Paginated list (Edge Function; metadata keys at root next to data, Stripe-style flat shape)
{ data: [...], error: null, total: 142, page: 1, page_size: 20, total_pages: 8 }
```

## Error Codes

```
AUTH_001  — Authentication required
AUTH_002  — Insufficient permissions
VAL_001   — Validation failed
PAY_001   — Payment processing failed
RES_001   — Resource not found
RATE_001  — Rate limit exceeded
```

- Format: `DOMAIN_NNN` (3-letter domain + 3-digit number)
- Message is human-readable (safe to show to users)
- Full error details logged server-side only (see `error-sanitization` standard)

## HTTP Status Codes

| Code | When                                 |
| ---- | ------------------------------------ |
| 200  | Success with data                    |
| 201  | Resource created                     |
| 204  | Success, no content (delete)         |
| 400  | Validation error (client's fault)    |
| 401  | Not authenticated                    |
| 403  | Authenticated but not authorized     |
| 404  | Resource not found                   |
| 409  | Conflict (duplicate, state mismatch) |
| 429  | Rate limited (include `Retry-After`) |
| 500  | Server error (never expose details)  |

## Rules

- **Never** return HTTP 200 with an error body — use the correct status code
- Frontend checks `error` field first, then reads `data`
- Error `message` is the user-facing string — no stack traces, no internal details
- Paginated lists put metadata at the **same level** as `data` (flat object, Stripe-style); use **`total`** for filtered row count, not an ambiguous top-level `count`
- Edge Functions: use `new Response(JSON.stringify({ data, error }), { status, headers })`
- RPC functions: return the data directly (Supabase wraps it), throw for errors
- See also: `response-shaping` for what goes inside the `data` field (DTO tiers)

## Write RPCs return raw entity (no envelope)

The envelope `{ data, total, ... }` applies to **list reads only**. Write RPCs (`create_*`, `update_*`, `delete_*`, `deactivate_*`, `*_change_*`) return the mutated row **directly**, not wrapped. Rationale:

- Mutations have no pagination metadata to envelope; the caller already knows the operation succeeded if no error is thrown
- Wrapping a single row in `{ data: row }` is noise: the consumer must unwrap it before use
- Errors are signalled by `RAISE EXCEPTION` (Postgres) which becomes a Postgrest error response with status code; the envelope is read-side only

If a write needs to return multiple values (e.g., `{ new_role, audit_log_id }`), return a JSON object with those fields at the top level. Do not add an artificial `data` wrapper.

## Paginated list RPC (boilerplate contract, **snake_case**, **flat**)

Postgres functions that `RETURNS json` use **snake_case** keys. List metadata lives at the **root next to `data`**, same idea as [Stripe list objects](https://docs.stripe.com/api/pagination) (`data` + `has_more` flat), extended with offset fields when the UI uses page numbers.

**Always**

| Key    | Type  | Meaning                                                |
| ------ | ----- | ------------------------------------------------------ |
| `data` | array | Rows for this page (nested row fields also snake_case) |

**Offset** (admin tables, search, `?page=`): add these **sibling** keys (omit cursor keys below):

| Key           | Type | Meaning                                                                                |
| ------------- | ---- | -------------------------------------------------------------------------------------- |
| `total`       | int  | Rows matching filters (entire result set, not just this page)                          |
| `page`        | int  | Current page, **1-based**, clamped to `[1, total_pages]`                               |
| `page_size`   | int  | Max rows returned (clamped server-side, e.g. 1–100)                                    |
| `total_pages` | int  | `ceil(total / page_size)`; use **`1` when `total` is 0** for a stable empty first page |

Example (offset):

```json
{
  "data": [
    {
      "id": "…",
      "created_at": "2026-04-02T12:00:00.000Z"
    }
  ],
  "total": 142,
  "page": 2,
  "page_size": 20,
  "total_pages": 8
}
```

**Cursor / keyset** (feeds, large streams): add these **sibling** keys (omit `total` / `page` / `total_pages` unless you accept the cost of `COUNT` and document it):

| Key           | Type           | Meaning                           |
| ------------- | -------------- | --------------------------------- |
| `has_more`    | bool           | More items after this page        |
| `next_cursor` | string \| null | Opaque token for the next request |
| `prev_cursor` | string \| null | Optional, for bidirectional UIs   |

Example (cursor):

```json
{
  "data": [{ "id": "…", "created_at": "2026-04-02T12:00:00.000Z" }],
  "has_more": true,
  "next_cursor": "ZXlK…",
  "prev_cursor": null
}
```

**Rules**

- **No nested `pagination` object** for new RPCs; keeps parsing uniform (`response.data`, `response.total`, `response.has_more`, …).
- **One list key:** prefer **`data`** for all new list RPCs. Legacy RPCs that use a resource name (e.g. `users`) or a nested wrapper should be migrated when touched.
- **Supabase RPC:** errors are **not** in the JSON body. The `{ data, error }` wrapper applies to **Edge Functions** and HTTP handlers.
- **Optional HTTP polish:** public REST gateways may add Stripe-like `object: "list"` and `url`; not required on internal RPC JSON.
- **Frontend:** see `frontend/pagination`; map `total` → `totalCount`, `total_pages` → `pageCount`, etc., in hooks.

## Batch Operation Responses

```ts
// When processing multiple items, some may fail
{
  data: {
    succeeded: [
      { id: "1", status: "created" },
      { id: "2", status: "created" },
    ],
    failed: [
      { id: "3", error: { code: "VAL_001", message: "Price must be positive" } },
    ],
  },
  error: null, // null because the request itself succeeded
}
```

- HTTP 200 even if some items failed (the request succeeded, individual items didn't)
- HTTP 400 only if the entire batch request is invalid
- Include per-item error with the same `{ code, message }` format
- Frontend should display partial success: "2 of 3 items created. 1 failed."
