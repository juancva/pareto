# Edge Function Design

Edge Functions are stateless, idempotent, and return proper HTTP status codes.
Design for retries — every function must be safe to call twice.

## Idempotency Pattern

```ts
// Use idempotency key to prevent duplicate processing
Deno.serve(async (req) => {
  const { idempotency_key, ...payload } = await req.json();

  // Check if already processed
  const { data: existing } = await supabase
    .from('events')
    .select('id')
    .eq('idempotency_key', idempotency_key)
    .single();

  if (existing) {
    return new Response(JSON.stringify({ data: { already_processed: true }, error: null }), {
      status: 200,
    });
  }

  // Process and record
  await processPayment(payload);
  await supabase.from('events').insert({ idempotency_key, ...payload });

  return new Response(JSON.stringify({ data: { processed: true }, error: null }), { status: 200 });
});
```

## HTTP Status Codes

| Code | When | Example |
|------|------|---------|
| 200 | Success | Resource created, payment processed |
| 400 | Bad input | Missing required field, invalid format |
| 401 | Not authenticated | No auth token, expired session |
| 403 | Not authorized | User lacks permission |
| 404 | Not found | Resource doesn't exist |
| 409 | Conflict | Duplicate idempotency key |
| 500 | Server error | Unexpected failure |

## Response Format

Use `{ data, error }` envelope — consistent with `response-envelope` and `error-taxonomy` standards.
The HTTP status code communicates success/failure — a `success` field is redundant.

```ts
// Success
return new Response(
  JSON.stringify({ data: result, error: null }),
  { status: 200, headers: { 'Content-Type': 'application/json' } }
);

// Error
return new Response(
  JSON.stringify({ data: null, error: { code: 'AUTH_001', message: 'Not authenticated' } }),
  { status: 401, headers: { 'Content-Type': 'application/json' } }
);
```

See also: `supabase/response-envelope`, `global/error-taxonomy`

## Rules

- Stateless: no in-memory state between invocations
- Idempotent: safe to call multiple times with same input
- Fast: target < 1 second execution, offload heavy work
- Validate all inputs at the top (guard clauses)
- Log errors to `system_logs` table
- CORS headers for browser-invoked functions

Ref: https://supabase.com/docs/guides/functions/best-practices
