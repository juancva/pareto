# ADR-0113: Data fetching: one query factory per entity, prefetched on the server

Accepted, 2026-05-26.

## Context

A Server Component that wanted to prefetch had to repeat the mapping of the hook, or let the page flash a skeleton.

## Decision

1. `packages/hooks/src/queries/<entity>.ts` exports the types, the mapper and the `queryOptions`. It has no
   `"use client"` and receives the Supabase client as an argument. The hook only wraps it.
2. Lists and admin tables prefetch on the server and hydrate the client cache (`HydrationBoundary`, not
   `initialData`). Static pages fetch only on the server. Data behind a click fetches only in the browser.
3. Filters in the URL are parsed by one shared module, so server and client build the same cache key. If they
   differ, the prefetch is wasted and the skeleton returns.

## Consequences

- The first paint has data, and one mapper serves both sides.
- The server waits for the query before responding.
- The recipe is in `docs/standards/data-fetching.md`.
