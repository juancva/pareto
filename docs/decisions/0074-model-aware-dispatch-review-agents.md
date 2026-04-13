---
ID: ADR-0074
TITLE: Model-Aware Dispatch for Review Agents
AI_CONTEXT: Load when dispatching reviewer agents, choosing model tiers for review loops, or optimizing token cost in orchestrators
DEPENDENCIES: [ADR-0073]
---

# 0074. Model-Aware Dispatch for Review Agents

**Date:** 2026-04-12
**Status:** accepted

## Context and Problem Statement

All review orchestrators (full-review-loop, full-review) dispatch reviewer agents at their definition-time model (usually opus) regardless of context. Verification passes (iteration 2+) only confirm fixes were applied correctly, which is pattern matching, not deep reasoning. Light tier reviews are quick sanity checks. Both waste opus tokens on work that sonnet handles equally well. The Agent tool supports `model:` override at call site, enabling orchestrators to choose cheaper models dynamically.

## Considered Options

- **Model-aware dispatch (static reassignment + dynamic override)** -- orchestrators choose model based on check type, iteration number, and review tier
- **Two-pass escalation (Sonnet triage then Opus deep)** -- run cheap pass first, escalate findings to opus
- **Haiku for mechanical checks** -- use haiku for naming, imports, formatting checks
- **No change (all opus)** -- keep current behavior

## Decision Outcome

**Chosen:** Model-aware dispatch -- three-factor decision matrix (check type, iteration, tier) applied at dispatch time via Agent tool `model:` override.

Two-pass escalation rejected: each agent starts with clean context (no inheritance), so the second pass re-reads all files from scratch, doubling prompt cost. Only viable if triage filters >70% of files, which is unpredictable.

Haiku rejected: lacks reasoning depth for even mechanical code review. Cannot distinguish context (hardcoded color vs design token), producing too many false positives.

### Consequences

- Positive: Light tier and iteration 2+ verification use sonnet, reducing token cost without sacrificing quality for pattern-matching checks
- Positive: code-reviewer --lite (checks 1-7) enables mechanical-only passes at sonnet cost
- Positive: mobile-reviewer uses sonnet for UI-only diffs, opus only when auth/native modules involved
- Positive: frontend-review-loop orchestrator changed from opus to sonnet (pattern matching, not deep reasoning)
- Negative: security-reviewer and architecture-reviewer always stay opus (false negatives in security are catastrophic)
- Negative: Critical findings from security/architecture in iter 2+ still require opus verification (exception to the sonnet-for-verification rule)

## Implementation

Codified as Pattern 9 in `agent-os/standards/global/ai-loop-safety-patterns.md`. Applied to:

| Artifact | Change |
|----------|--------|
| `full-review-loop.md` | Light tier forces sonnet; iter 2+ forces sonnet (exception: Critical security/arch findings) |
| `full-review.md` | mobile-reviewer: sonnet for UI-only, opus for auth/native |
| `code-reviewer.md` | --lite flag (checks 1-7 only, dispatched with sonnet) |
| `frontend-review-loop/SKILL.md` | model: opus changed to model: sonnet |
| `create-agent/SKILL.md` | Orchestrator checklist includes model-aware dispatch |
| `CLAUDE.md` | Pattern 9 mentioned in progressive depth bullet |
