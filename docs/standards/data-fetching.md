# Data fetching

## Which way to load

By default prefetch on the server with the factory and `HydrationBoundary`, and read with the hook. Use the hook alone only for data behind an interaction.

## Factory

- A factory param that changes the result has no default: defaults live once, in the parsers of `search-params.ts`, or server and browser build different keys.
- Cache the path of a private file, never its signed URL, which expires inside the cache.

## Query keys

The key of an organization's data starts with `organizationKeys.one(organizationId)`: that prefix is what gets cleared when the person loses access.

## Hybrid page

Copy `apps/web/app/(app)/admin/users/page.tsx`: it prefetches with the factory and wraps the table in `HydrationBoundary`. Do not pass rows as `initialData` or cast them in the page: the mapping of the factory is lost and a renamed field becomes `undefined` in silence.

Prefetch in the outermost layout whose components use the read: further in, the server draws the page empty and React reports a hydration error.

The page and the client build params with one `toXParams()` from `search-params.ts`, or the prefetch is wasted.

## Cache freshness

Take `staleTime` from `CACHE_TIERS` (`packages/hooks/lib/query-config.ts`), never a number.

## Mutations

Optimistic updates are only for what can be undone at once, such as a switch. Never for a creation, several steps, or money.

## Exceptions

Lint does not see these, so review checks them:

- A live value copied into local state, or the result of a write shown as live data.
- A value that stops being true with no write, such as an expiry. No notice comes: read the clock with `useHasPassed()`.
- A screen that needs a role, a membership or a session. The server checks only on entry: copy `AdminGate`.

Never read `cookies()`, `headers()` or the client bound to cookies inside `serverCache()` or `"use cache"`: Next.js throws only when the page runs.
