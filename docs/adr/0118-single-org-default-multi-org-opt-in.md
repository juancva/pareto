# ADR-0118: One organization per user by default

Accepted, 2026-05-31.

## Context

Many B2B products let a user belong to several organizations, but supporting that costs a membership table, RLS on
it, an active organization in the token and a switcher.

## Decision

The default is one organization per user, with the role on `profiles` (ADR-0028). Several organizations is a
choice made when forking; the fork guide asks about it.

## Consequences

- Adding it later is a large refactor. `docs/specs/multi-org-readiness.md` maps what it touches. It is a starting
  point to plan again, not a plan to execute.
