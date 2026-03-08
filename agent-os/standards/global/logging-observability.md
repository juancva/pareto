# Logging & Observability

Know what happened, when, and why — without logging PII.

> **Analogía:** Como las cámaras de seguridad de un edificio — no graban conversaciones privadas (PII), pero sí registran quién entró, a qué hora, y por qué puerta. Si algo sale mal, puedes revisar la grabación.

## Structured Logging (Server-Side)

```ts
// BAD: console.log strings
console.log('User created: ' + userId);

// GOOD: structured JSON logs
logger.info('user.created', {
  userId,
  method: 'email',
  duration_ms: 142,
});
```

- Always JSON format — parseable by log aggregators
- Include: action, actor (userId, not email), duration, result
- Never include: passwords, tokens, PII (email, phone, address)

## Client-Side Error Tracking

```ts
// Centralized error reporter
export function reportError(error: Error, context?: Record<string, unknown>) {
  // Development: console
  if (process.env.NODE_ENV !== 'production') {
    console.error(error, context);
    return;
  }

  // Production: send to observability layer (PostHog primary, Sentry complement)
  import('@/lib/observability').then(({ reportError: report }) => report(error, context));
}

// Usage in Error Boundary
componentDidCatch(error: Error, info: React.ErrorInfo) {
  reportError(error, { component: info.componentStack });
}

// Usage in React Query
onError: (error) => reportError(error, { query: 'products.list' }),
```

## Core Web Vitals Monitoring

```ts
// Track LCP, FID, CLS — the 3 metrics Google cares about
import { onLCP, onFID, onCLS } from 'web-vitals';

onLCP(metric => reportMetric('LCP', metric));
onFID(metric => reportMetric('FID', metric));
onCLS(metric => reportMetric('CLS', metric));
```

## Log Levels

| Level | When | Example |
|-------|------|---------|
| `error` | Something broke, needs attention | Failed payment, DB timeout |
| `warn` | Unexpected but handled | Rate limit hit, deprecated API call |
| `info` | Business events | User signup, order placed, feature flag toggled |
| `debug` | Development only | Query results, state changes |

## Correlation IDs (Trace a Request End-to-End)

```ts
// Generate a unique ID per request — pass it through the entire chain
const requestId = crypto.randomUUID();

// Frontend: attach to every API call
const { data } = await supabase.rpc('get_products', {}, {
  headers: { 'x-request-id': requestId },
});

// Edge Function: read and pass along
const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
logger.info('products.fetched', { requestId, userId, count: data.length });

// Now you can search logs: "Show me everything for request abc-123"
```

> **Para novatos:** Correlation IDs son como un número de tracking de un paquete — puedes seguir una solicitud desde que el usuario hizo click hasta que el servidor respondió.

## What to Log vs What NOT to Log

| Log this | Don't log this |
|----------|---------------|
| User ID (uuid) | Email, phone, name |
| Action performed | Password or token values |
| Error message | Full error stack in production |
| Duration (ms) | Credit card numbers |
| Status code | Session cookies |
| Request ID | IP address (anonymize if needed) |

## Giving Logs to Claude for Debugging

```
When something goes wrong, copy the relevant log and tell Claude:

"This error is happening in production. Here's the structured log:
{
  'level': 'error',
  'action': 'payment.create',
  'userId': 'abc-123',
  'requestId': 'req-456',
  'error': 'insufficient_funds',
  'duration_ms': 342
}
What could cause this and how do I fix it?"
```

## AI Debugging Loop (PostHog MCP)

When PostHog MCP is configured, Claude Code can query errors directly — no copy-paste from dashboard.

```
Error in PostHog → Claude Code queries MCP → gets stack trace +
session replay + context → proposes fix → you verify
```

Pattern:
1. Error spike appears in PostHog
2. Open Claude Code: "Query PostHog MCP for this error: [error-name]"
3. Claude retrieves: stack trace, frequency, affected users, session replay link
4. Claude proposes fix with full context
5. Implement → test → deploy → verify error resolved in PostHog

This loop works in 3 moments:
- **Dev-time** (during BUILD): immediate feedback on errors you just introduced
- **Review-time** (during REVIEW): reviewer queries context for flagged issues
- **Production** (from MONITOR): diagnose and fix production incidents

See `docs/infrastructure/posthog/README.md` for MCP setup.

## Rules

- **Structured JSON** over string concatenation — always
- **Never log PII** — see `error-sanitization` standard
- **Client errors → observability layer** (PostHog primary, Sentry complement) — not just console
- **Core Web Vitals** — track in production to catch performance regressions
- **Log levels matter** — `error` triggers alerts, `info` is for dashboards, `debug` is dev-only
- **Include correlation IDs** — trace a request from frontend to backend to DB
- **Give logs to Claude** — structured logs = faster AI debugging
- **AI debugging:** use PostHog MCP server via Claude Code to query errors without copy-paste from dashboard
- See also: `database/event-logging` for the 3 DB event tables
- See also: `devtools-debugging` for reading logs in the browser
- See also: `observability-developer-workflow` for the full development cycle integration
