# Service-Role Client

`lib/supabase/service.ts` is the single source of truth for the service-role client. Always import `"server-only"` at the top — never expose the service-role client to the browser.

```ts
// BAD — no server-only guard, SUPABASE_SERVICE_ROLE_KEY can leak to client bundles
import { createClient } from "@supabase/supabase-js";

export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}
```

```ts
// BAD — service-role client instantiated inside a component or hook
"use client";
import { createServiceClient } from "@/lib/supabase/service";

export function AdminPanel() {
  const supabase = createServiceClient(); // NEVER — this runs in the browser
}
```

```ts
// GOOD — server-only guard prevents import in client bundles
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { Database } from "@/lib/database.types";

// Creates a service_role client that bypasses RLS.
// Only use for server-side admin operations (logging RPCs, admin tasks).
export function createServiceClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}
```

## Why

- `"server-only"` causes a **build-time error** if the module is imported in a Client Component — without it, `SUPABASE_SERVICE_ROLE_KEY` silently becomes `undefined` in the browser bundle or, worse, gets included in the bundle and sent to the client
- The service-role client bypasses all RLS policies — any misuse grants full DB access to whoever can trigger the code path
- Centralizing in one file (`lib/supabase/service.ts`) makes auditing straightforward: one place to check for service-role usage

## Rules

- `import "server-only"` must be the first import in `lib/supabase/service.ts`
- Only use `createServiceClient()` in: Route Handlers, Server Actions, Edge Functions, Cron job handlers — never in Client Components or shared utilities that can be imported client-side
- Never pass a service-role client as a prop or through context — it must stay in the server layer
- Use the regular server client (`lib/supabase/server.ts`) for reads that respect RLS; reserve service-role only for operations that genuinely need to bypass RLS (system logging, admin writes, background jobs)
- Do not add a second service-role utility file — `lib/supabase/service.ts` is the SSoT

## Cross-references

- `supabase/client-selection` — which of the 3 Supabase clients to use and when
- `global/security-first` — never trust the frontend; all privileged operations server-side
- `supabase/rls-pragmatic` — understanding what service-role bypasses
- `global/server-actions-security` — auth + validation + authorization checks before calling service-role operations
