# ADR-0138: New projects copy the migrations as they are

Accepted, 2026-12-22.

## Context

`scripts/create-project.sh` rebuilt the migrations from a dump of `public`. That lost function revokes, scheduled
jobs, settings rows and extensions, and the first reset of a new project failed.

## Decision

The script copies `supabase/migrations/` unchanged. The squash of `dev` into `main` stays, guarded by ADR-0096.

## Consequences

- A new project gets the same database the template tests.
- Creating a project does not touch the template's local Supabase.
