---
ID: ADR-0039
TITLE: Planning ID Schema V2
AI_CONTEXT: Load when creating, reviewing, or migrating plan task IDs, or when running planning skills (shape-spec, audit-plan, refine-phase, execute-plan, review-to-plan)
DEPENDENCIES:
  - decisions/0026-design-first-workflow.md
---

# 0039. Planning ID Schema V2

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

The planning pipeline accumulated anti-pattern task IDs over time: decimal phases (`3.5A-1`), combined letters (`4AB-1`, `4FG-1`), mixed case (`1D-1a`), and inconsistency between plan.md and plan-status.yml (`2-1` vs `2A-1`). These formats broke parseability, made parallel execution grouping ambiguous, and complicated PM tool sync. No formal validation existed.

## Considered Options

- **Strict `{phase}{LETTER}` format (v2)** -- single number + single uppercase letter per task (e.g., `1A`, `2B`, `10C`). Subtasks use dot notation (`1A.1`). Max 26 tasks per phase. Schema version field for backward compatibility.
- **Keep v1 with linting** -- add validation on top of the existing ad-hoc format. Would still allow `N.M`, `N-M`, and letter-based phase grouping.
- **Fully numeric hierarchical IDs** -- `1.1.1` style WBS notation. Clean but loses the visual distinction between phase (number) and task (letter).

## Decision Outcome

**Chosen:** Strict `{phase}{LETTER}` format (v2) -- the format is minimal (2 chars for most plans), unambiguous, and forces scope discipline (max 26 tasks per phase). The `concept:` field in `depends_on` provides resilience to renumbering. Structured `parallel_groups` YAML replaces prose-based parallelism notes.

### Consequences

- All 5 planning skills enforce v2 via regex `^(0|[1-9][0-9]*)([A-Z])$` and a 16-check validation phase in audit-plan
- Mid-plan insertions use "add next letter" or "renumber phases +1" instead of decimal phases
- Existing blueprint-master plan migrated from v1 to v2 (43 tasks, 21 milestones, 72 Linear issues renamed)
- Old plans with `schema_version: 1` or absent enter legacy mode with a migration warning
- `parallel_groups` are now machine-parseable YAML blocks with `group_id`, `tasks`, `execution`, `isolation` fields
