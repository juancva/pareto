---
ID: ADR-0002
TITLE: Testing Setup in Phase 1
AI_CONTEXT: Load when deciding when to introduce tests or evaluating the testing strategy for the boilerplate.
DEPENDENCIES: []
TECH: [domain]
---

# 0002. Testing Setup in Phase 1

**Date:** 2026-03-06
**Status:** accepted

## Context and Problem Statement

When should testing infrastructure (Vitest, Playwright, AI-assisted E2E) be introduced in the boilerplate build order? Adding it too late means features get built without tests and retrofitting becomes painful.

## Considered Options

- **Phase 1 (foundation)** — set up testing infrastructure alongside core features so every feature is tested from the start
- **Phase 2 (after core features)** — add tests once the product shape is clearer, avoid over-testing early abstractions
- **Per-project only** — leave testing setup to each project that forks the boilerplate

## Decision Outcome

**Chosen:** Phase 1 — testing infrastructure included in the foundation so every feature built after it has tests from day one.

### Consequences

- Every Phase 1+ feature is tested as it's built, not retrofitted
- Slightly more upfront setup cost
- Projects forked from the boilerplate inherit a working test setup (Vitest for unit/integration, Playwright for E2E)
- AI-assisted E2E options (Vercel Agent Browser, TestSprite) scaffolded as optional layer
