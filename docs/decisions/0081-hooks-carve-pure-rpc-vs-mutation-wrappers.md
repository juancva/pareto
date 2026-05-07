---
TITLE: Hooks Carve (Pure-RPC in @blueprint/hooks, Server-Action Mutations in apps/web/lib/hooks)
AI_CONTEXT: Records Phase 3 S2 carve. Pure-RPC query hooks (and their realtime companions) live in `packages/hooks/` for cross-platform reuse (web + mobile). Web-only mutation wrappers that call Server Actions stay in `apps/web/lib/hooks/`. Future contributors must place new hooks based on this rule, not by feature folder.
DEPENDENCIES:
  - packages/hooks/src/use-app-settings.ts
  - apps/web/lib/hooks/use-update-user-role.ts
  - agent-os/standards/global/monorepo-conventions.md
  - agent-os/standards/global/platform-package-rules.md
  - agent-os/standards/global/backend-layer-selection.md
  - docs/qa/baselines/2026-05-03-architecture-baseline.md
TECH: [nextjs, expo, monorepo, supabase]
---

# ADR-0081: Hooks Carve (Pure-RPC vs Server-Action Mutations)

**Status:** Accepted
**Date:** 2026-05-05
**Deciders:** juancva (project owner), Claude (executing the walrus plan)
**Plan:** `~/.claude/plans/planea-como-mejoramos-para-luminous-walrus.md` (Phase 3 S2)

## Context

Pre-Phase-3, hooks lived inconsistently:
- Some pure-RPC query hooks (`useAppSettings`, `useAdminUsers`) sat in `apps/web/lib/hooks/`, web-only by accident.
- Mutation hooks that called `withAction()` Server Actions also sat in the same folder.
- A nascent `packages/hooks/` had a few realtime hooks but no clear admission rule.

Mobile already had its own duplicate hook patterns. Cross-platform reuse was not happening.

## Decision

Two-layer carve based on what the hook calls:

| Hook calls... | Lives in... | Reusable from mobile? |
|---------------|-------------|------------------------|
| Pure RPC (`supabase.rpc(...)` directly) | `packages/hooks/` | YES |
| Server Action (`withAction(...)`, `'use server'`) | `apps/web/lib/hooks/` | NO (Next.js-only) |
| Realtime broadcast / `postgres_changes` | `packages/hooks/` | YES (uses `createClient()` from `@blueprint/db` which platform-resolves) |

Web pages import either layer freely. Mobile screens import only from `packages/hooks/`. Mutations on mobile go through Edge Functions (`supabase.functions.invoke`), not Server Actions; mobile-side mutation hooks live in `packages/hooks/` with that mechanism, never in `apps/web/lib/hooks/`.

A third "web shell" thin layer is permitted: `apps/web/lib/hooks/use-app-settings.ts` may re-export from `@blueprint/hooks/use-app-settings` so existing web call sites do not break. This is a single re-export line, not duplicated logic.

## Consequences

**Positive:**
- Cross-platform reuse is the default for query hooks. A new entity needs one query hook in `packages/hooks/` plus optional web mutation in `apps/web/lib/hooks/`.
- The folder placement rule is mechanical (look at what the hook calls), so AI tools and humans put new files in the right place without thinking.
- The realtime hooks (Phase 3 S1, `useRealtimeChannel`) live in `packages/hooks/` precisely because the `createClient()` from `@blueprint/db` handles the platform split.

**Negative / accepted:**
- Some duplication between the web shell `useAppSettings` (re-export) and the package `useAppSettings` (actual). Acceptable: it is a one-line re-export, not duplicated logic. Phase 6A flagged a minor shape duplication (`AdminUsersResponse` interface) which is a follow-up cleanup, not a structural problem.
- A hook that mixes pure RPC reads with Server Action writes (e.g., `useAdminUsers` returns the list AND exposes `updateRole` from the same hook) cannot live cleanly in either layer. The fix is to split: query in `packages/`, mutation in `apps/web/`. The cost is two hooks per entity instead of one.

## When to revisit

Reopen if:
- React 19 / Next 16 ships universal Server Actions that work in Expo (then mutations could move to `packages/`).
- The web shell layer accumulates >10 thin re-exports — at that point, `packages/hooks` exports could be re-exported from a single barrel `apps/web/lib/hooks/index.ts` instead of per-file shells.
- Mobile starts calling Server Actions through a polyfill — then the mechanism rule above must be updated.
