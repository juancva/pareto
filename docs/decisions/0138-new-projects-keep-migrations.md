---
ID: ADR-0138
TITLE: New projects copy the migrations as they are
AI_CONTEXT: Load when changing scripts/create-project.sh or when a new project misses grants, cron jobs or app_settings rows.
DEPENDENCIES:
  - docs/decisions/0096-post-squash-hardening-protocol.md
TECH: [supabase, database]
---

# 0138. New projects copy the migrations as they are

**Date:** 2026-12-22
**Status:** accepted

## Context

`scripts/create-project.sh` dumped the `public` schema and split it into three migrations by default. A dump
loses function revokes, `cron.job` rows, `app_settings` rows and extensions such as `pg_cron`. The script also
added `public.notifications` to the realtime publication, a table that ADR-0131 removed, so the first
`supabase db reset` of a new project failed. The step dated from 57 migrations; the template now has 9.

## Decision

The script copies `supabase/migrations/` unchanged. The `--no-squash` flag is gone. The squash of `dev` into
`main` stays, guarded by `scripts/verify-post-squash-hardening.sql` (ADR-0096).

## Consequences

- A new project gets the same database the template tests.
- Creating a project no longer starts or stops the template's local Supabase.
