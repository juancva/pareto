---
paths:
  - "supabase/functions/**"
---

# Edge Function Standards

## Error Tracking (MANDATORY)

Every edge function MUST have dual error coverage:

1. **External service** — Sentry `captureException()` or equivalent (best-effort, never throws)
2. **DB fallback** — `logError()` to `system_logs` table (reliable, queryable, 90-day retention)

### Required pattern per function

```typescript
import { captureException } from '../_shared/sentry.ts';
import { logError } from '../_shared/logger.ts';

// In every catch block — BOTH must fire:
captureException(error, { source: 'function-name' });
await logError('function-name', error.message, { status_code: 500 });
```

### Checklist for new or edited edge functions

- [ ] External error tracking initialized (Sentry or equivalent)
- [ ] Every `catch` block calls BOTH external tracker AND DB logger
- [ ] Function registered in `docs/architecture/technical-inventory/edge-functions.md`
- [ ] CORS handled via shared utility (`_shared/cors.ts`)

## Shared Utilities

All edge functions use utilities from `supabase/functions/_shared/`:
- `cors.ts` — CORS headers
- `logger.ts` — `logError()`, `logWarn()`, `logInfo()` to `system_logs` table
- Error tracking SDK (Sentry or equivalent)

Check shared utilities BEFORE creating new helpers — avoid duplication.
