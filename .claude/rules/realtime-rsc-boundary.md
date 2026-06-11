---
paths:
  - "apps/web/app/**"
standards:
  - supabase/realtime-by-default
  - global/data-fetching-strategy
---

# Realtime RSC Boundary (Edit-Time Enforcement)

**Policy:** mutable data NEVER travels as a static RSC prop into a client component. A server component that fetches a mutable listed entity either seeds the canonical hook's cache (Mechanism A "Live Query": prefetch/setQueryData + HydrationBoundary) or stays RSC-pure behind a `RealtimeRefreshListener` (Mechanism B "Live Refresh"). Never both for the same UI.

Standard (SSoT): `agent-os/standards/supabase/realtime-by-default.md` ("RSC boundary" section). Terms: root `CONTEXT.md`.

## Trigger

Flag when ALL of these are true:

1. Editing a `.tsx` file under `apps/web/app/**` with NO `"use client"` directive (a Server Component / layout / page)
2. The file fetches a mutable listed entity (any `supabase.rpc("get_*")`, an auth guard like `requireActiveUser()`, or a `lib/**/get-*.ts` helper for a listed entity)
3. A value derived from that fetch is passed as a prop to a client component (the prop carries entity fields: name, avatar, role, content, status)
4. The file does NOT wrap the tree in `HydrationBoundary` seeding that entity's queryKey, AND no `RealtimeRefreshListener` covers the consuming surface

## Listed entities

Same READ-path table as `.claude/rules/entity-hook-ssot.md` (profile, admin users, audit logs, app settings, legal pages). New entities join both rules when their canonical hook lands.

## Do NOT flag

- Immutable/config props (route constants, feature flags resolved at build, `appName` when the surface is already covered by the app-settings listener)
- Props passed between CLIENT components (the hook is upstream; live data flows)
- Seeding code itself (`setQueryData`/`prefetchQuery` + `dehydrate` in the layout)
- RSC-pure trees with a mounted listener for the entity's channel
- Test files

## Flag format

```
[realtime-rsc-boundary: should-fix] {file}:{line} passes mutable {entity} data as a static RSC prop to {Component}.
The prop freezes at request time while the entity's realtime subscription updates the hook cache.
Fix (pick ONE):
1. Mechanism A (default): {Component} consumes use{Entity}() from @repo/hooks; seed the cache in the layout
   (setQueryData/prefetchQuery with {entity}QueryOptions + HydrationBoundary). Exemplar: NavUser.
2. Mechanism B (RSC-pure/anon surface): keep the prop server-side only and mount
   <RealtimeRefreshListener channel="..." event="..." /> in the closest covering layout. Exemplar: legal pages.
```

## Reference

- Standard: `agent-os/standards/supabase/realtime-by-default.md` (RSC boundary section)
- Data fetching: `agent-os/standards/global/data-fetching-strategy.md` (ADR-0113)
- Exemplars: `docs/architecture/patterns/canonical-module-patterns.md` ("Realtime surface" category)
