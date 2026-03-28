# ADR-0026: UI-First Before Business Logic

**Status:** accepted
**Date:** 2026-03-27
**Deciders:** Juan Camilo

## Context

Blueprint's original plan mixed backend and UI tasks in the same phases (e.g., Phase 1D had both admin RPCs and admin portal UI). This led to UI being wired to RPCs before the visual design was approved, risking rework when the UI needed changes after seeing it live.

In 2026, Component-Driven Development (CDD) is the standard approach: build UI components with mock/stub data first, get visual approval, then wire to real backend. This prevents wasted work on rejected designs and produces better UX decisions.

## Decision

All new UI (pages, significant components, layouts) follows a 4-step design-first workflow:

1. **Component research** (`/find-ui-components`): search platform registries before building custom
2. **Mockup**: box-drawing layout + component table + design token choices
3. **Human approval**: wait for explicit sign-off before writing implementation code
4. **Implementation**: build with approved components, wire to real RPCs

Backend RPCs can be built in parallel with steps 1-3 (they don't depend on UI shape).

## Exceptions

- Trivial UI tweaks (< 3 elements changed)
- Bug fixes that don't change UI structure
- Text-only changes (copy, translations)
- Backend work (API, DB, edge functions)

## Consequences

- UI phases are separate from backend phases in plans
- `/shape-spec` task YAML blocks include `design_research_required: true` for UI tasks
- Planner splits UI tasks into research, mockup, and implementation sub-tasks
- `/product-discovery` asks about design approach preferences early

## SSoT Relationship

- **Standard** (`agent-os/standards/frontend/design-first-workflow.md`): defines WHAT and WHY
- **Rule** (`~/.claude/rules/design-first-workflow.md`): defines WHEN it triggers
- **Skill** (`/design-first-ui`): defines HOW to execute the workflow

## Related

- ADR-0023: DataTable in boilerplate (component-first approach for tables)
- `~/.claude/skills/design-first-ui/SKILL.md` (existing skill, 5-step workflow)
- `~/.claude/agents/ui-builder.md` (has skill pre-loaded)
