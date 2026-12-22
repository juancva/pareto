# ADR-0009: Local Supabase, a dev branch, and a squash into main

Accepted, 2026-03-14.

## Context

The template is forked. Without a rule, forks inherit messy history and dozens of incremental migrations.

## Decision

Develop against local Supabase. `feat/*` merges into `dev`, and `dev` reaches `main` only through
`scripts/squash-to-main.sh`, which squashes commits and migrations. There is no staging branch.

## Consequences

- `main` is always clean and forkable; `dev` may be messy.
- A cloud Supabase project is needed only for a demo or a real deploy.
- A squash can lose security settings. ADR-0096 covers that.
