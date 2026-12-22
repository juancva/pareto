# ADR-0088: One hook per entity owns reading it

Accepted, 2026-05-13.

## Context

Four bugs had one cause: a component read an entity by its own path, so it missed the mapping, the cache
version of the avatar or the live update. Includes the former ADR-0081.

## Decision

Each entity has one hook in `packages/hooks/src/`. It owns the RPC call, the mapping, the storage URLs, the cache
key and the realtime subscription. Client code reads the entity only through it.

- Server Components, Server Actions and guards may call Supabase directly, but import the same mapper.
- A mutation hook that calls a Server Action lives in `apps/web/lib/hooks/`, because it needs Next.js.
- An exception carries a `WHY: ` comment.

## Consequences

- A schema change touches one file instead of every consumer.
- Rule: `.claude/rules/entity-hook-ssot.md`. How the query is built: ADR-0113.
