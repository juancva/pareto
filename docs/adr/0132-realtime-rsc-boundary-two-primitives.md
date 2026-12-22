# ADR-0132: Two ways to keep a server-rendered page live

Accepted, 2026-06-10.

## Context

Hooks updated live, but data passed from a Server Component as props stayed frozen.

## Decision

- **Live Query**, the default: the client component reads the entity hook, and the server only fills its cache.
  Data that changes never travels as a prop into a client component.
- **Live Refresh**, only for pages rendered entirely on the server: `RealtimeRefreshListener` calls
  `router.refresh()` when a broadcast arrives.
- Never both for the same UI.

## Consequences

- In Live Refresh the action must call `updateTag`. `revalidateTag` serves the old page to the first request, which
  is the refresh itself.
- The refresh waits a second, because the broadcast leaves before the cache is cleared.
- A page for visitors without a session needs its own policy on `realtime.messages`.
