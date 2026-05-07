---
TITLE: Realtime Hooks Architecture (Deep useRealtimeChannel + Two Intentional Exceptions)
AI_CONTEXT: Records the consolidation outcome of Phase 3 S1. One deep hook (`useRealtimeChannel`) replaced four near-clone broadcast hooks; two other realtime hooks (`useRealtimeProfile`, `useRealtimeNotifications`) stay separate by design because they differ in mechanism, not just configuration. Future consolidation attempts that try to fuse them must read this ADR first.
DEPENDENCIES:
  - packages/hooks/src/use-realtime-channel.ts
  - packages/hooks/src/use-realtime-profile.ts
  - agent-os/standards/global/software-fundamentals.md
  - agent-os/standards/global/architecture-vocabulary.md
  - docs/qa/baselines/2026-05-03-architecture-baseline.md
  - docs/decisions/0078-phase-3-deepening-scope-trim.md
TECH: [nextjs, supabase, expo, monorepo]
---

# ADR-0079: Realtime Hooks Architecture (Deep `useRealtimeChannel` + Two Intentional Exceptions)

**Status:** Accepted
**Date:** 2026-05-05
**Deciders:** juancva (project owner), Claude (executing the walrus plan)
**Plan:** `~/.claude/plans/planea-como-mejoramos-para-luminous-walrus.md` (Phase 3 S1)

## Context

Pre-Phase-3, the project had four near-clone realtime hooks for broadcast streams:

- `useRealtimeAppSettings`
- `useRealtimeAdminAuditLogs`
- `useRealtimeLegalPages`
- `useRealtimeAdminUsers`

Each was 30+ lines that differed in three strings (channel name, broadcast event, React Query invalidate key). The architecture baseline flagged this as shallow duplication that AI tools would copy-paste again on the next entity. Two other realtime hooks (`useRealtimeProfile`, `useRealtimeNotifications`) sat next to them and looked superficially similar.

## Decision

1. **Consolidate the four broadcast hooks into one deep hook**: `packages/hooks/src/use-realtime-channel.ts`. The interface takes three props (`channel`, `event`, `invalidateKey`); the implementation hides the auth listener, TOKEN_REFRESHED re-subscribe, SIGNED_OUT teardown, and ref-stabilized invalidate-key plumbing.

2. **Keep two realtime hooks separate by design**:
   - `useRealtimeProfile`: derives `userId` from `getClaims()` to scope the channel name to `user:${userId}:profile`. The async claim resolution makes its mount lifecycle differ from the static-channel case.
   - `useRealtimeNotifications`: subscribes to a `postgres_changes` stream with row-level filters, not a broadcast channel. The supabase-js subscription mechanism is fundamentally different.

The "two-adapters rule" from `agent-os/standards/global/architecture-vocabulary.md` applies: two consumers of the same shape would justify a shared interface; two consumers with mechanism differences are not the same shape.

## Consequences

**Positive:**
- Forks adding a new broadcast entity wire realtime with one call instead of copy-pasting 30 lines.
- The deep hook concentrates the security-critical listener logic (TOKEN_REFRESHED, SIGNED_OUT) so future hardening lands in one place; the SIGNED_OUT teardown added in Phase 5A.4 + the race guard in Phase 5B-3 are good examples.
- The interface (3 props) is the test surface; tests at `packages/hooks/__tests__/use-realtime-channel.test.ts` exercise behavior, not internals.

**Negative / accepted:**
- The two excepted hooks duplicate the auth-listener plumbing (TOKEN_REFRESHED + SIGNED_OUT) inline. We accept this duplication because forcing them into `useRealtimeChannel` would either:
  - Add async config (a `userIdFromClaims: () => Promise<string>` prop) that complicates the simple-case interface, or
  - Add a `pgChanges` mode flag that turns the deep hook into a shallow dispatcher.
  Both moves violate Pocock fundamental 3 (deep modules over shallow).

## When to revisit

Reopen this decision if:

- A third user-scoped realtime hook appears (then `useRealtimeProfile` patterns become a real seam, and a higher-level abstraction can carry two adapters).
- A third `postgres_changes` consumer appears (same logic for `useRealtimeNotifications`).
- The auth-listener boilerplate in the two excepted hooks drifts from `useRealtimeChannel` (a regression risk).
