# Design-First Workflow

When a task involves creating new UI (page, component, layout, or significant visual change), enforce the design-first sequence.

## Trigger

The current task involves:
- A new page or route with UI
- A new component (not a utility/hook)
- A significant layout change or redesign
- A feature with both UI and logic layers

## Enforced sequence

1. **Component research** — Run `/find-ui-components` (or delegate to `ui-component-researcher` agent) to find existing platform components before building custom
2. **Mockup** — Present a box-drawing layout or screenshot showing the proposed UI structure, component sources, and design token choices
3. **User approval** — Wait for explicit approval before writing implementation code
4. **Implementation** — Build using approved components and design tokens (invoke `/design-first-ui` skill)

## Skip for

- Trivial tweaks (< 3 UI elements changed)
- Bug fixes that don't change UI structure
- Text-only changes (copy, translations)
- Backend work (API, DB, edge functions)
- Existing component prop changes

## Why

UI approved before connecting logic prevents: (1) rework from rejected designs, (2) accidental custom components when platform alternatives exist, (3) design system violations caught too late.

## Integration

- `/design-first-ui` skill implements the full workflow
- `ui-builder` agent has this skill pre-loaded
- `builder` agent delegates UI portions to `ui-builder` when tasks include UI layer
- `/full-review` includes `design-reviewer` for UI changes at all tiers
