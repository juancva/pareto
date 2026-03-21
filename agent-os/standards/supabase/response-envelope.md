# Response Envelope: Consistent API Responses

Every RPC function and Edge Function returns the same structure.

> **Analogía:** Como un sobre de correo — siempre tiene remitente, destinatario y contenido en el mismo formato. No importa qué haya adentro, el sobre siempre se lee igual.

## Standard Format

```ts
// Success
{ data: { ... }, error: null }

// Error
{ data: null, error: { code: "DOMAIN_001", message: "Human-readable description" } }

// With pagination
{ data: [...], error: null, count: 42 }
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

| Code | When |
|------|------|
| 200 | Success with data |
| 201 | Resource created |
| 204 | Success, no content (delete) |
| 400 | Validation error (client's fault) |
| 401 | Not authenticated |
| 403 | Authenticated but not authorized |
| 404 | Resource not found |
| 409 | Conflict (duplicate, state mismatch) |
| 429 | Rate limited (include `Retry-After`) |
| 500 | Server error (never expose details) |

## Rules

- **Never** return HTTP 200 with an error body — use the correct status code
- Frontend checks `error` field first, then reads `data`
- Error `message` is the user-facing string — no stack traces, no internal details
- `count` field only present when response is a paginated list
- Edge Functions: use `new Response(JSON.stringify({ data, error }), { status, headers })`
- RPC functions: return the data directly (Supabase wraps it), throw for errors
- See also: `response-shaping` for what goes inside the `data` field (DTO tiers)

## Pagination Response Format

```ts
// Cursor-based pagination (preferred for Supabase)
{
  data: [...items],
  error: null,
  pagination: {
    count: 142,          // Total items
    hasMore: true,       // More items available
    cursor: "eyJ...",    // Opaque cursor for next page
  }
}

// Offset-based (simpler, for small datasets)
{
  data: [...items],
  error: null,
  pagination: {
    count: 142,
    page: 2,
    pageSize: 20,
    totalPages: 8,
  }
}
```

- Use cursor-based for large/real-time datasets (more performant)
- Use offset-based for admin tables with page numbers
- See `frontend/pagination` standard for UI patterns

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
