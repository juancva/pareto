# ADR-0132: Realtime RSC boundary: two-primitive system (Live Query / Live Refresh)

**Status:** Accepted
**Date:** 2026-06-10
**Cross-ref:** ADR-0088 (entity-hook SSoT), ADR-0098 (realtime 4-event lifecycle), ADR-0113 (canonical data fetching), `agent-os/standards/supabase/realtime-by-default.md` §"RSC boundary"

---

## Context

Realtime coverage ended at the React Query hook layer (8/9 entity hooks wired,
broadcast triggers + `realtime.messages` policies in place), but RSC-rendered
surfaces consuming the same entities had no refresh path. Two user-visible
symptoms:

1. Sidebar avatar/name (`nav-user.tsx`) did not update live: the `(app)` layout
   fetched the profile server-side (`requireActiveUser()`) and passed **static
   props** down to client components, freezing the value at request time while
   `useProfile()`'s realtime subscription kept the cache fresh elsewhere.
2. Public `/legal/{terms,privacy}` (pure RSC, anon) did not reflect admin edits
   live; the `legal-pages-updates` broadcast topic existed but only the admin
   editor consumed it, and `upsert-legal-page` never invalidated any cache tag.

## Decision

A named two-primitive system, part of the ubiquitous language (root `GLOSSARY.md`):

- **Mechanism A "Live Query" (universal default):** the client component reads
  the canonical entity hook (realtime included). The RSC seeds the cache with
  the SAME `queryOptions` factory (`prefetchQuery`, or `setQueryData` when the
  row is already fetched, e.g. by an auth guard: zero extra fetch) +
  `HydrationBoundary`. **Golden rule: mutable data never travels as a static
  RSC prop into a client component.**
- **Mechanism B "Live Refresh" (RSC-pure/anon surfaces only):** one generic
  `RealtimeRefreshListener` ({channel, event, debounceMs=1000}) mounted in the
  closest covering layout calls a debounced `router.refresh()`; the data fetch
  is tag-cached (`React.cache` + `unstable_cache`) and the mutating server
  action calls **`updateTag`**.
- Never both mechanisms for the same UI.

Exemplars: NavUser (A), legal pages (B). Enforcement in 4 layers: standard
(`supabase/realtime-by-default`), edit-time rule
(`.claude/rules/realtime-rsc-boundary.md`), `review-foundations-axis` Section 4,
`canonical-module-patterns.md` "Realtime surface" categories.

## Hard-won implementation facts (verified live 2026-06-10)

- **`updateTag`, not `revalidateTag`.** Next 16 `revalidateTag(tag, profile)`
  has stale-while-revalidate semantics: the FIRST request after invalidation
  (the listener's debounced refresh) is served the OLD `unstable_cache` entry,
  and no later refresh follows, so the live push silently no-ops. It was masked
  for app-settings because the admin tab's own `router.refresh()` consumed the
  stale hit first; legal pages (single anon consumer) hit it for real.
  `updateTag` hard-expires the tag (read-your-writes, Server Actions only).
- The 1s deferred/debounced refresh stays: the DB trigger broadcasts at UPDATE
  commit, BEFORE the action reaches its cache invalidation.
- Anon surfaces need a `realtime.messages` SELECT policy for the topic
  (permissive policies OR-merge, so widening one topic does not widen admin
  topics) + the SQUASH NOTE convention.

## Alternatives rejected (do not re-propose)

- Listener + `router.refresh()` for NavUser: slower, re-runs the whole RSC
  tree, ignores the existing hook + subscription.
- Both mechanisms on the same UI: redundant, double cost.
- Legal pages fresh-on-load only: the live push is a deliberate template demo
  of the listener pattern for forks (CaC-for-forks justification).

## Consequences

- `SiteHeader`/`AppSidebar`/`NavUser` no longer accept user/role props; they
  read `useProfile()` (interface change recorded in the technical inventory).
- `app-settings-listener.tsx` deleted in favor of the generic
  `realtime-refresh-listener.tsx`.
- New migration `*_legal_pages_realtime_anon.sql` + post-squash guard now
  asserts 5 named `realtime.messages` policies.
