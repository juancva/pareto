---
ID: ADR-0088
TITLE: Entity-Hook SSoT pattern (one canonical hook per domain entity)
AI_CONTEXT: Load when creating or modifying client-side reads of domain entities (Profile, AppRole, Organization, AuditLog), when reviewing why packages/hooks/src exists, or when components are tempted to call supabase.from() directly. Defines the SSoT contract: hooks own DTO mapping, URL derivation, realtime subscription, and cache-bust.
TECH: [supabase, nextjs, react-query, realtime]
DEPENDENCIES:
  - ../../agent-os/standards/global/entity-hook-ssot.md
  - ../../agent-os/standards/supabase/realtime-by-default.md
---

# 0088. Entity-Hook SSoT Pattern

**Date:** 2026-05-13
**Status:** accepted
**Deciders:** Juan Camilo Vásquez

## Context

During the realtime refactor on `feat/admin-edit-user-dialog`, four bugs shared the same root cause: domain entity data was accessed through multiple paths simultaneously, and when one path changed, the others didn't get notified.

**Concrete incidents in this session:**

1. `useProfile` changed its return contract (raw `avatar_url` path → full public URL with cache-bust), but `auth-button.tsx` kept calling the old `getPublicAvatarUrl()` helper on top of the already-converted URL, causing 400 Bad Request from double-escaped URLs.
2. Admin RPCs (`get_admin_users`, `get_admin_audit_logs`) didn't include `updated_at` in the projection, so `getPublicStorageUrl(client, bucket, path, version)` always received `undefined` as version, meaning every admin avatar had the same browser-cached URL regardless of profile updates.
3. Three places in admin UI used Radix `<Avatar>` + `<AvatarImage>` inline instead of going through the `UserAvatar` component, each inheriting the same stale-state bug (initials disappear after avatar removal without page refresh).
4. `ProfileForm` received avatar URL via server props from the parent, bypassing the realtime subscription entirely — realtime mutations updated the React Query cache but never reached the component.

**Pattern:** Each bug was caused by a consumer accessing entity data through a path that was not connected to the canonical transformation logic.

Convex solves this natively via reactive queries. In Supabase + React Query, discipline must substitute for native reactivity.

## Decision

Every domain entity in the READ-path has ONE canonical hook in `packages/hooks/src/`. This hook is the sole owner of:

- The `supabase.rpc(...)` call wrapped in `useQuery`
- DTO mapping (raw DB response → typed TypeScript object)
- Storage URL derivation with cache-bust (`getPublicStorageUrl(client, bucket, path, updated_at)`)
- Realtime subscription wiring (via `useRealtimeChannel` or inline channel)
- Cache key ownership (for mutation invalidation)

All client code (React components, custom hooks in `apps/`) MUST import from `@pareto/hooks` and go through the canonical hook. Direct `supabase.rpc()` or `supabase.from()` calls for listed entities are prohibited without an authorized-skip comment.

**Scope:** READ-path only. Mutation hooks for web-only admin actions (no mobile equivalent) may live in `apps/web/lib/hooks/` until mobile needs them.

**Server-side exemptions:** Server Components, Server Actions, auth guards, and anon-safe helpers may call Supabase directly because they run without a React Query context. If they transform the response to the same DTO shape, they MUST import the mapper from the canonical package rather than duplicating it.

## Alternatives Considered

**`defineEntity()` abstraction:** Define entities as objects that auto-generate hooks, mappers, and channel subscriptions. Rejected: with 7 entities today, the abstraction overhead is not justified. Revisit when the entity count exceeds 10.

**Shared DTO mappers in `packages/db/src/entities/`:** Extract the raw → typed transformation into a shared package imported by both the hook and any server-side caller. Rejected for now: the current 7 entities can be handled by discipline + authorized-skip comments without a structural change. Revisit when two independent callers need the same mapper.

**Migrate to Convex:** Native reactivity eliminates the entire class of drift bugs. Not in scope: Supabase is the established data layer for this project.

**Per-consumer rule only:** Add a lint rule without the canonical hook pattern. Rejected: linting without a positive pattern ("use X instead of Y") is harder to follow and doesn't prevent new drift.

## Consequences

**Positive:**

- Any consumer that uses `@pareto/hooks` gets cache-bust, realtime, and DTO mapping for free.
- A single file to update when the entity schema changes, instead of N consumers.
- The edit-time rule (`.claude/rules/entity-hook-ssot.md`) and the review check (code-review item 16) make it impossible to accidentally bypass the hook without being flagged.

**Negative:**

- Adds indirection: a dev adding a new admin feature must first check if a hook exists in `packages/hooks/` before calling Supabase directly.
- Web-only mutation hooks that grow to need mobile coverage require a move to `packages/hooks/` at that point.

## Enforcement

- Edit-time: `.claude/rules/entity-hook-ssot.md` (path-scoped to `apps/web/**` and `apps/mobile/**`)
- Review time: `/code-review` checklist item 16
- Authorized-skip format: `// entity-hook-ssot: bypass — {reason} — authorized by {name} on {YYYY-MM-DD}`

## References

- Standard: `agent-os/standards/global/entity-hook-ssot.md`
- Canonical hook example: `packages/hooks/src/use-profile.ts`
- Realtime standard: `agent-os/standards/supabase/realtime-by-default.md`
- Storage URL cache-bust: `packages/db/src/storage.ts::getPublicStorageUrl`
- Prior ADR on public URLs in mappers: `docs/decisions/0087-public-urls-in-hooks-mappers.md`
