# Correlation IDs

Every request gets a unique `x-request-id` header — trace it from frontend click to DB log.

> **Analogía:** Como el número de tracking de un paquete — puedes seguir una solicitud desde que el usuario hizo click hasta que el servidor respondió, sin importar cuántos servicios intermedios pasó.

## Pattern

```ts
// proxy.ts — inject x-request-id if not present
const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
const response = NextResponse.next();
response.headers.set('x-request-id', requestId);
```

```ts
// Client — attach to every RPC / Edge Function call
const requestId = crypto.randomUUID();

const { data } = await supabase.rpc('get_orders', {}, {
  headers: { 'x-request-id': requestId },
});
```

```ts
// Edge Function — read, log, forward downstream
const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();

await supabase.from('system_logs').insert({
  level: 'info',
  action: 'orders.fetched',
  request_id: requestId,
  user_id: userId,
  metadata: { count: data.length },
});
```

## What It Enables

- Search all logs for a single request: `WHERE request_id = 'abc-123'`
- Correlate frontend error (PostHog session replay) ↔ backend log ↔ DB audit entry
- Pass to Claude when debugging: "Here are all logs for `request_id: abc-123`"

## Rules

- Generate in `proxy.ts` if header not present — propagate via cookies or response headers
- Frontend should generate its own for client-initiated calls (no proxy involved)
- Edge Functions: always read from request header first, fallback to `crypto.randomUUID()`
- Include `request_id` in every `system_logs` entry
- Never log `request_id` alongside PII — it's a trace token, not a user identifier
- See also: `global/logging-observability`, `database/event-logging`
