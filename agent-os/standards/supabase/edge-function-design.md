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
    return new Response(JSON.stringify({ already_processed: true }), {
      status: 200,
    });
  }

  // Process and record
  await processPayment(payload);
  await supabase.from('events').insert({ idempotency_key, ...payload });

  return new Response(JSON.stringify({ success: true }), { status: 200 });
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

```ts
// Always return JSON with consistent structure
return new Response(
  JSON.stringify({ success: true, data: result }),
  { status: 200, headers: { 'Content-Type': 'application/json' } }
);

return new Response(
  JSON.stringify({ success: false, error: { code: 'AUTH_001', message: '...' } }),
  { status: 401, headers: { 'Content-Type': 'application/json' } }
);
```

## Rules

- Stateless: no in-memory state between invocations
- Idempotent: safe to call multiple times with same input
- Fast: target < 1 second execution, offload heavy work
- Validate all inputs at the top (guard clauses)
- Log errors to `system_logs` table
- CORS headers for browser-invoked functions

Ref: https://supabase.com/docs/guides/functions/best-practices
