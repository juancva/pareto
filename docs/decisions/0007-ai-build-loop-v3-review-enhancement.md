---
ID: ADR-0007
TITLE: AI Build Loop v3 Review Enhancement — 6 Reviewers, /deslop Mandatory, /simplify Auto-Trigger
AI_CONTEXT: Load when modifying the AI Build Loop, /full-review command, reviewer agents, or /deslop and /simplify skills. Defines how reviews scale and when cleanup skills activate.
DEPENDENCIES: []
---

# 0007. AI Build Loop v3 Review Enhancement

**Date:** 2026-03-11
**Status:** accepted

## Context and Problem Statement

The AI Build Loop step 4 (`/full-review`) launched 4 reviewers in parallel (code, security, frontend, performance). Two gaps existed: (1) no dedicated check for architectural violations (dependency direction, layer breaches, SSoT) or missed edge cases (race conditions, boundary values, state machine gaps), and (2) AI-generated code slop and over-engineering accumulated without a proactive cleanup mechanism — `/deslop` and `/simplify` existed but were never triggered automatically.

## Considered Options

- **Option A — Integrate within existing steps** — Add architecture-reviewer and edge-cases-reviewer as mandatory reviewers in `/full-review` (up to 6 total with dynamic scaling). Make `/deslop` mandatory after agents report. Auto-trigger `/simplify` when reviewers flag should-fix findings involving near-duplicates or over-engineering. Loop stays at 9 steps.
- **Option B — Add /simplify and /deslop as separate numbered steps** — Insert new steps 4.5 and 4.6 into the build loop, making them explicit and always-run regardless of review findings.

## Decision Outcome

**Chosen:** Option A — Integrate within existing steps. Adding formal steps would increase overhead on every feature without proportional benefit. `/deslop` runs once (mandatory in `/full-review` after agents report, before synthesis). `/simplify` runs conditionally (auto-triggered only when reviewers flag simplifiable code). After `/simplify` runs, re-enter Development Zone at step 3 (unit tests) to validate changes.

### Consequences

- Positive: Review coverage doubles (4→6 mandatory reviewers) without adding loop steps. AI slop is caught proactively. Over-engineering gets auto-simplified with re-validation.
- Negative: `/full-review` takes longer with 6 agents. The auto-simplify→re-test cycle can extend the Development Zone for complex PRs.
