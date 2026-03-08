# Edge Function Organization

Shared code, utilities, and types for Supabase Edge Functions.

> **Analogía:** Como organizar una cocina de restaurante — los condimentos compartidos (shared modules) están en un lugar central, no cada chef tiene su propio frasco de sal. Pero cada plato (function) tiene su propia receta.

## Directory Structure

```
supabase/functions/
├── _shared/                    ← Shared modules (underscore prefix = not deployed as functions)
│   ├── cors.ts                 ← CORS headers (see cors-shared-module)
│   ├── supabase-client.ts      ← Authenticated + service role client factories
│   ├── validation.ts           ← Shared Zod schemas
│   ├── errors.ts               ← Error response helpers (see error-taxonomy)
│   └── types.ts                ← Shared TypeScript types
├── create-checkout/
│   └── index.ts                ← One function per endpoint
├── handle-webhook/
│   └── index.ts
└── send-email/
    └── index.ts
```

## Shared Client Pattern

```ts
// supabase/functions/_shared/supabase-client.ts
import { createClient } from '@supabase/supabase-js';

export function createServiceClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
}

export function createAuthClient(authHeader: string) {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
}
```

## Function Template

```ts
// supabase/functions/my-function/index.ts
import { corsHeaders } from '../_shared/cors.ts';
import { createAuthClient } from '../_shared/supabase-client.ts';

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req.headers.get('origin')) });
  }

  const supabase = createAuthClient(req.headers.get('Authorization')!);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response('Unauthorized', { status: 401 });

  // Business logic here...
});
```

## Rules

- **`_shared/` for shared code** — underscore prefix prevents Supabase from deploying it as a function
- **One function per endpoint** — each folder in `functions/` is a deployable unit
- **Import from `_shared/`** — never duplicate CORS, client creation, or validation logic
- **Close connections** — Edge Functions are short-lived, clean up Supabase clients
- **Environment variables** — use `Deno.env.get()`, never hardcode
- **Naming**: function folders use kebab-case (`create-checkout`, `handle-webhook`)
- See also: `cors-shared-module` for the CORS implementation
- See also: `edge-function-design` for stateless/idempotent design principles
- See also: `error-taxonomy` for error response format
