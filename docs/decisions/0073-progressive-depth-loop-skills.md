---
ID: ADR-0073
TITLE: Progressive Depth as Default for Loop Skills
AI_CONTEXT: Load when building, reviewing, or modifying any loop/orchestrator skill that dispatches agents or iterates over files/routes/sections
DEPENDENCIES:
  - standards/global/ai-loop-safety-patterns.md
---

# 0073. Progressive Depth as Default for Loop Skills

**Date:** 2026-04-12
**Status:** accepted

## Context and Problem Statement

Loop and orchestrator skills (visual-qa-loop, ui-ux-review-loop, full-review-loop) defaulted to maximum depth on every invocation: all viewports, all reviewers, full checklists from iteration 1. Token cost scales linearly with depth, but most iterations find issues concentrated in a subset of routes/sections. Running at full depth on clean items wastes tokens without adding value.

Prior art already existed: visual-qa reduced default viewports from 5 to 3 with `--thorough` override, and execute-plan added `--quick` deslop mode. This decision formalizes and extends those patterns into a mandatory principle for all loop skills.

## Considered Options

- **Progressive depth with thorough override** — Default to cheap triage (P0/P1 only, single viewport, minimal agents); escalate only where findings exist; `--thorough`/`--deep`/`--full` flags restore max depth
- **Always max depth** — Every iteration runs at full depth for completeness; accept the token cost as the price of quality
- **User-selected depth at invocation** — Require the user to choose depth level every time (no smart default)

## Decision Outcome

**Chosen:** Progressive depth with thorough override — it applies Pareto (80/20) to token consumption: the cheap triage pass catches 80%+ of issues, and expensive passes are reserved for areas that actually need them.

### Consequences

- Loop skills consume fewer tokens by default (estimated 40-60% reduction for clean codebases)
- New loop skills must implement cheap defaults or fail artifact quality scoring
- `--thorough` flag becomes a convention across all loop skills (consistency)
- Risk of missing issues that only appear at full depth on iteration 1 (mitigated by escalation logic and `--thorough` override)
- Three new patterns formalized in `ai-loop-safety-patterns` standard: Pattern 6 (Progressive Depth), Pattern 7 (Conditional Reviewer Triggers), Pattern 8 (Cheap Default + Flag for Thorough)

### Skills updated

| Skill | Changes |
|-------|---------|
| `visual-qa-loop` | Desktop-only triage, Mobile escalation for clean routes, Tablet in final pass only, `--thorough` flag, smart re-screenshots without exceptions |
| `ui-ux-review-loop` | `--max N` (default 3 waves), triage-first waves (P0/P1 quick scan), `--cross-page` opt-in for Phase 5 |
| `full-review-loop` | `--lite` flag, deslop `--quick` always, lint skip on iter 2+, domain-mapped reviewer dispatch, conditional reviewer triggers (performance: 50+ lines, design: 5+ JSX lines) |

### Propagation

- Standard updated: `agent-os/standards/global/ai-loop-safety-patterns.md` (Patterns 6, 7, 8)
- CLAUDE.md user-level: mandatory principle under Pareto (80/20)
- `/skill-creator`: Progressive Disclosure section updated with loop skill guidance
- `/create-agent`: Orchestrator checklist added (tiered depth, --max, domain-mapped dispatch)
