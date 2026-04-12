---
ID: ADR-0019
TITLE: Progressive Testing Strategy
AI_CONTEXT: Load when planning testing phases, adding test tools, or questioning why Playwright/E2E isn't in Phase 1B
DEPENDENCIES:
  - ../product/roadmap-ideas.md
---

# 0019. Progressive Testing Strategy

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

The original master plan bundled all testing infrastructure (Vitest + Playwright) into Phase 1B alongside logging and route guards. This blocked Phase 1C (Essential UX: account page, OAuth, avatar) behind testing setup that provides no immediate value for making the boilerplate forkable. The user wants to start using the boilerplate with a real app sooner — headers, forms, and account management are higher priority than automated E2E tests.

## Considered Options

- **Progressive testing adoption** — Vitest in Phase 1B (cheap, immediate ROI), E2E in Tier 3, AI testing in Tier 4
- **All testing upfront (original plan)** — Vitest + Playwright together in Phase 1B before any UX features
- **Testing at the end (Phase 5)** — defer all testing including Vitest to after all features

## Decision Outcome

**Chosen:** Progressive testing adoption — distribute testing tools across tiers based on when they provide value.

| Tool | Phase | Rationale |
|------|-------|-----------|
| Vitest | 1B | ~15 min setup, validates every subsequent phase with `pnpm test:unit` |
| Vercel agent-browser | 3F | By Tier 3 there are 15+ features with real multi-step flows to test |
| Playwright | 3F | Cross-browser CI — after agent-browser proves value |
| TestSprite | 4C | Autonomous regression only valuable when boilerplate is near-complete |

### Consequences

- Unit tests are available from Phase 1B onward — every phase can validate its implementation immediately
- Phase 1C (Essential UX) is unblocked faster — no waiting for Playwright setup
- E2E tests arrive later, meaning Phases 1C-2D rely on manual QA (`claude --chrome`, `/visual-qa`) for browser testing
- Per-phase test tasks (1C-3, 1D-3, etc.) stay in their phases but only write unit tests — E2E coverage comes retroactively in Phase 3F
