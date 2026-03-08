# Error Taxonomy

Consistent error codes and response format across all API boundaries.

> **Analogía:** Como los códigos de error de un banco — "fondos insuficientes" siempre es el mismo código sin importar la sucursal. Si cada endpoint inventa sus propios códigos, el frontend se vuelve un caos de ifs.

## Error Response Format

```ts
// Every API response that can fail uses this shape
type ApiResponse<T> = {
  data: T | null;
  error: {
    code: string;       // Machine-readable: 'AUTH_001', 'VAL_003'
    message: string;    // Human-readable: 'Email is already registered'
    field?: string;     // Optional: which form field caused it
  } | null;
};
```

## Error Code Structure

```
PREFIX_NUMBER

Prefix = domain (3-4 chars uppercase)
Number = sequential within domain (3 digits)
```

| Prefix | Domain | Example |
|--------|--------|---------|
| `AUTH` | Authentication | `AUTH_001` — Invalid credentials |
| `AUTHZ` | Authorization | `AUTHZ_001` — Insufficient permissions |
| `VAL` | Validation | `VAL_001` — Invalid input format |
| `BIZ` | Business logic | `BIZ_001` — Insufficient balance |
| `PAY` | Payments | `PAY_001` — Payment failed |
| `RATE` | Rate limiting | `RATE_001` — Too many requests |
| `SYS` | System/internal | `SYS_001` — Service unavailable |

## HTTP Status Mapping

| Status | When to use | Error prefix |
|--------|------------|-------------|
| 400 | Invalid input, validation failure | `VAL_*` |
| 401 | Not authenticated | `AUTH_*` |
| 403 | Authenticated but not authorized | `AUTHZ_*` |
| 404 | Resource not found | Varies |
| 409 | Conflict (duplicate, state mismatch) | `BIZ_*` |
| 422 | Business rule violation | `BIZ_*` |
| 429 | Rate limit exceeded | `RATE_*` |
| 500 | Unexpected server error | `SYS_*` |

## Implementation Pattern

```ts
// Edge Function / RPC error response
function errorResponse(status: number, code: string, message: string, field?: string) {
  return new Response(JSON.stringify({
    data: null,
    error: { code, message, field },
  }), { status, headers: { 'Content-Type': 'application/json' } });
}

// Usage
if (!parsed.success) {
  return errorResponse(400, 'VAL_001', parsed.error.issues[0].message, parsed.error.issues[0].path[0]);
}
```

## Frontend Error Handling

```tsx
// Map error codes to user-facing actions
const mutation = useMutation({
  mutationFn: createOrder,
  onError: (error) => {
    if (error.code === 'VAL_001' && error.field) {
      form.setError(error.field, { message: error.message });
    } else if (error.code?.startsWith('PAY_')) {
      toast.error(error.message);
    } else {
      toast.error('Something went wrong. Please try again.');
    }
  },
});
```

## Rules

- **One error format everywhere** — `{ data, error: { code, message, field? } }`
- **Machine-readable codes** — prefix + number, never just strings
- **Human-readable messages** — the `message` field should be safe to display to users
- **Never expose stack traces or internal details in production** — see `error-sanitization`
- **Field-level errors include the `field` key** — so the frontend can highlight the right input
- **Log the full error server-side** — only return sanitized version to client
- See also: `error-sanitization` for what to log vs return
- See also: `response-envelope` for the full API response format
- See also: `form-patterns` for displaying errors in forms
