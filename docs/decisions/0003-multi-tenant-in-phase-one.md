---
ID: ADR-0003
TITLE: Multi-Tenant Architecture in Phase 1
AI_CONTEXT: Load when designing database schema, RLS policies, or evaluating when to add multi-tenancy to a project.
DEPENDENCIES: []
TECH: [domain]
---

# 0003. Multi-Tenant Architecture in Phase 1

**Date:** 2026-03-06
**Status:** accepted

## Context and Problem Statement

Multi-tenancy (tenant isolation via `tenant_id` on every table + RLS policies) is an architectural decision that affects DB schema, RLS, API design, and admin scoping. The question is whether to include it in Phase 1 (foundation) or defer it to when a specific project needs it.

## Considered Options

- **Phase 1 (foundation)** — include `tenant_id` FK on every table from the start, zero cost if a project doesn't need it
- **Phase 2 or later** — add multi-tenancy when a specific project needs it
- **Per-project only** — never include it in the boilerplate, each project decides independently

## Decision Outcome

**Chosen:** Phase 1 — retrofitting multi-tenancy into an existing app is one of the hardest refactors in web development. `tenant_id` column + RLS + JWT claims added upfront costs nothing when not needed (ignored column), but saves enormous effort when needed.

### Consequences

- Zero cost if a forked project doesn't use multi-tenancy (column is just ignored)
- Dramatically easier to activate multi-tenancy if needed — infrastructure is already there
- ~55% of target app types need multi-tenancy, but the architectural risk of missing it is disproportionately high
- Every table in the boilerplate must include `tenant_id FK` in its schema
