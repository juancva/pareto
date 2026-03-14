---
ID: ADR-0009
TITLE: Supabase Local + 3-Level Branch Strategy + Migration Squash
AI_CONTEXT: Load when discussing development workflow, branch strategy, migration management, or local development setup
DEPENDENCIES: []
---

# 0009. Supabase Local + 3-Level Branch Strategy + Migration Squash

**Date:** 2026-03-14
**Status:** accepted

## Context and Problem Statement

Blueprint is a boilerplate meant to be forked for new projects. Without a clean development workflow, forks inherit messy git history (WIP commits, fix-typo commits) and dozens of incremental migration files. The boilerplate needs a workflow where `main` is always clean and forkable, while development can be messy and iterative.

## Considered Options

- **Supabase Local (Docker) + 3-level branches + migration squash** — local dev via Docker containers, `main ← dev ← feat/*` branch hierarchy, `supabase migration squash` before merging to main
- **Cloud-only development** — develop directly against a Supabase cloud project
- **2-level branches (main + feature)** — no intermediate `dev` branch
- **No migration squash** — keep all individual migration files

## Decision Outcome

**Chosen:** Supabase Local + 3-level branches + migration squash — provides the best balance of development freedom and fork cleanliness.

### Consequences

- Local dev is free, unlimited, and works offline — `supabase db reset` takes seconds
- Forked projects get clean `main` with consolidated migrations (1 file per domain, not 50 fix files)
- `dev` acts as a staging area where features are integrated before the clean squash to `main`
- Developers must learn the squash workflow (`scripts/squash-to-main.sh`)
- Cloud Supabase project is only needed for Edge Functions testing, Realtime with multiple clients, or demos
