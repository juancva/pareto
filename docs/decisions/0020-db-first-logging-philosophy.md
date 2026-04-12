---
ID: ADR-0020
TITLE: DB-First Logging Philosophy
AI_CONTEXT: Load when implementing logging, configuring observability, choosing between PostHog and DB logging, or setting up a new project's logging strategy
DEPENDENCIES:
  - ../database/supabase-foundation.md
  - ../infrastructure/posthog/
---

# 0020. DB-First Logging Philosophy

**Date:** 2026-03-23
**Status:** accepted

## Context and Problem Statement

Blueprint ships two independent logging systems: `lib/logging/` (4 Supabase tables via RPCs) and `lib/observability/` (PostHog client+server). Both were built but neither had a clear hierarchy. Developers didn't know when to use one, both, or which takes priority. Additionally, PostHog is a paid SaaS that could become unavailable if plans change, budgets shift, or the provider sunsets features.

## Considered Options

- **DB-first (DB logging as always-on baseline, PostHog as complement)** — DB logging on every server-side operation, PostHog added when configured for session replay, funnels, and real-time alerts
- **PostHog-first (PostHog as primary, DB as backup)** — Rely on PostHog for everything, DB only for compliance audit trails
- **Symmetric (both always required)** — Every event must go to both systems

## Decision Outcome

**Chosen:** DB-first — DB logging (`lib/logging/`) is the always-on baseline because it is owned infrastructure (your data, your DB, no vendor dependency, SQL-queryable, compliance-grade). PostHog (`lib/observability/`) is a valuable complement for capabilities DB cannot replicate (session replay, funnels, retention analysis, client-side tracking, real-time alerts).

### Consequences

- Every server-side try/catch, external API call, user mutation, and business event gets DB logging regardless of whether PostHog is configured
- Projects without PostHog still have full error tracking, audit trails, analytics, and integration logs
- PostHog adds value when present (session replay for debugging, funnels for product analytics) but is never the sole source of truth
- `lib/logging/` already calls `reportError()` as fallback when RPCs fail, so PostHog gets notified of logging infrastructure failures automatically
- Enforcement via `~/.claude/rules/logging-enforcement.md` (auto-detect patterns), code-reviewer check #11 (review time), builder self-check (implementation time), and project CLAUDE.md `## Logging Strategy` section (project config with industry-aware severity levels)
- Slight increase in DB write volume (acceptable trade-off for data ownership)
