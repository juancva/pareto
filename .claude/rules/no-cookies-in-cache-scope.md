---
paths: ["apps/web/**/*.ts", "apps/web/**/*.tsx", "apps/web/lib/**/*.ts", "apps/web/lib/**/*.tsx"]
---

# No cookies() Inside Cache Scope

Next.js 16 throws at runtime if `cookies()` (or any dynamic data source) is accessed inside `unstable_cache(...)` or a `'use cache'` function. Catch it at write time.

## Trigger

Editing or creating a `.ts` / `.tsx` file that contains BOTH:

1. A cache scope, any of:
   - `unstable_cache(...)` from `next/cache`
   - `'use cache'` directive at top of function or file
   - `revalidatePath`/`revalidateTag` wrappers that the project marks as cache scopes

2. Inside that scope, any of:
   - `cookies()` from `next/headers`
   - `headers()` from `next/headers`
   - `draftMode()` from `next/headers`
   - `createClient()` imported from `@/lib/supabase/server` (the cookie-bound server client)
   - `createClient()` imported from `@/lib/supabase/proxy` (also cookie-bound)

## Action

Surface as `[improvement: critical]`:

```
[critical] cookies() inside cache scope detected at {file}:{line}.
Next.js 16 will throw: "Route X used cookies() inside a function cached with unstable_cache()".

Fix: choose one of
1. Anon-safe data (public RPC, public table) -> use createAnonServerClient() from @/lib/supabase/anon
2. Privileged data (bypass RLS) -> use createServiceClient() from @/lib/supabase/service
3. User-specific data -> remove the cache scope (cannot cache per-user data with unstable_cache); use React cache() or move the call outside the cached function and pass values as args
```

## Why this rule exists

On 2026-04-06, the login page broke after `getPublicAppSettings()` called `createClient()` (cookie-bound) from inside `unstable_cache`. The error only surfaced at runtime on the first cached call. A static check at edit time would have caught it before commit.

## Skip when

- The cookies() call is OUTSIDE the cache scope and values are passed in as arguments (this is the official escape hatch from the Next.js docs)
- File is a test file
- File is `lib/supabase/server.ts` itself (the definition site)

## Related standard

Full HOW: the `project-standards` skill (`supabase-rpc-rls`) -- documents the 6 client variants:

1. browser (`@/lib/supabase/client`)
2. server with cookies (`@/lib/supabase/server`)
3. proxy (`@/lib/supabase/proxy`)
4. service-role (`@/lib/supabase/service`)
5. mobile (`@repo/db`)
6. anon server (cache-safe) (`@/lib/supabase/anon`)

## Enforcement behavior

- New code in diff only (do not flag pre-existing untouched code)
- Blocking severity (`critical`) -- this is a guaranteed runtime crash
- One reminder per file per session
