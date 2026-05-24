---
ID: ADR-0104
TITLE: Ecosystem Knowledge-Harvest Routing (user-level vs Pareto template)
AI_CONTEXT: Load when harvesting external knowledge (a course, article, or another project's learnings) into the Claude Code ecosystem and deciding whether it belongs in user-level ~/.claude, in the Pareto template, or both.
DEPENDENCIES: []
---

# 0104. Ecosystem Knowledge-Harvest Routing (user-level vs Pareto template)

**Date:** 2026-05-24
**Status:** accepted

## Context and Problem Statement

When harvesting transferable engineering judgment from an external source (e.g., the NQU Academy course) into the Claude Code ecosystem, a principle can live in two places: the user's personal layer (`~/.claude/`, applies to all their repos) or the Pareto template (`~/code/pareto/`, which forkers/installers receive). Forkers do NOT inherit the user's `~/.claude/`, so important behavior absent from Pareto silently disappears for them. A fast first pass during the NQU harvest had a 50% miss rate and conflated these two audiences, risking both duplication and gaps.

## Considered Options

- **Option A (chosen) -- Route by type, propagate important behavior to Pareto** -- Universal AI-directing behavior (debug, inherit, plan, explain) lives primarily in `~/.claude/` (rule or skill); code-pattern standards live in Pareto `agent-os/standards/`. Important behavior principles are ALSO baked into Pareto so installs are self-contained. One primary home per principle per repo; cross-repo propagation is deliberate; never duplicate within a single repo (cross-refs, not copies). Principles also route to their owning skill (`/debug`, `/grill-me`, `/plan-review-loop`) plus a rule only when always-on.
- **Option B -- Duplicate everything in both CLAUDE.md files** -- Rejected: creates drift (two copies to keep in sync), violates SSoT.
- **Option C -- Everything user-level, Pareto only references** -- Rejected: forks of the Pareto template would not inherit the code-pattern standards, defeating the template's self-contained purpose.

## Decision Outcome

**Chosen:** Option A -- routing by type with deliberate user→Pareto propagation for fork-relevant behavior. It respects SSoT within each repo while acknowledging the two distinct audiences (personal layer vs distributed template).

### Consequences

- Knowledge harvests now have a clear placement rubric; future sessions do not relitigate where a principle goes.
- Forkers of the Pareto template receive the important behavior out of the box, without needing the user's personal config.
- Cost: propagation is a deliberate step (managed via `/propagate-knowledge-to-docs-projects`, or a manual cross-write fallback if that tool is unavailable). One principle may legitimately exist in both repos, but each repo holds exactly one copy with a cross-ref.
- Adds a verdict to harvest workflows: a principle covered in one repo but missing in the other is PARTIAL (propagate), distinct from GENUINE-GAP (create) and COVERED-BY (no action).

## Revisit triggers

This ADR should be reopened (superseded by a new ADR, not edited) when:

1. The user adopts a sync mechanism that makes `~/.claude/` automatically available to forks (then propagation becomes unnecessary and the dual-audience model collapses).
2. Pareto stops being a forkable/installable template (then only the personal layer matters).
3. A third distribution target appears (e.g., a second template repo) and the two-audience model needs to become N-audience.
