---
ID: ADR-0004
TITLE: User Location, SMS, and Impersonation in Phase 1
AI_CONTEXT: Load when evaluating which features belong in Phase 1 vs later phases, or when reviewing boilerplate scope decisions.
DEPENDENCIES: []
TECH: [domain]
---

# 0004. User Location, SMS, and Impersonation in Phase 1

**Date:** 2026-03-06
**Status:** accepted

## Context and Problem Statement

Three features with lower cross-app-type coverage — User Location (~maps), SMS (~25% coverage), and Impersonation (~40% coverage) — were evaluated for phase placement. The default expectation was Phase 2 or 3 given their coverage percentages.

## Considered Options

- **Phase 1** — include alongside core features despite lower coverage numbers
- **Phase 2** — defer until high-value core features are complete
- **Phase 3 / per-project** — treat as niche features built on demand

## Decision Outcome

**Chosen:** Phase 1 — user decision based on the specific target app types this boilerplate aims to serve (marketplaces, booking, logistics, SaaS with support teams), where these three features appear early in the product lifecycle.

### Consequences

- Boilerplate ships with maps, SMS, and impersonation scaffolded from the start
- Projects that don't need these features ignore the stubs — zero cost
- Support/debugging workflows (impersonation) available from day one
- 2FA backup channel (SMS) available without Phase 2 wait
