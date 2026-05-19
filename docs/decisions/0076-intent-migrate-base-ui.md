---
ID: ADR-0076
TITLE: Intent to migrate Pareto to Base UI
AI_CONTEXT: Load when adding new UI primitives, evaluating shadcn/ui registry choices, or running the Base UI migration gates (Supabase UI, AI Elements #383, buttonVariants #9428, cmdk/vaul). Also load when reviewing component installs or design-system standards updates.
TECH: [shadcn, base-ui, radix, nextjs]
DEPENDENCIES:
  - ./0026-ui-first-decision.md
  - ./0036-pure-shadcn-radix-stack.md
DECISION_TYPE: technology-choice
SUPERSEDES: ADR-0036
---

# 0076. Intent to Migrate Pareto to Base UI

**Date:** 2026-04-13
**Status:** accepted (supersedes ADR-0036)

## Context

shadcn/ui has officially supported Base UI as a first-class primitive since January 2026.
The blockers documented in ADR-0036 were temporary, not philosophical. The situation has
changed enough to revisit the decision:

- shadcn/ui now ships 70+ components for both Radix and Base UI with identical import paths
- shadcnblocks supports Base UI across all 5 visual styles (`base-vega`, `base-nova`, etc.)
- The `npx shadcn create` CLI lets you pick your primitive at project init time
- MUI actively maintains Base UI; Radix has slowed since the WorkOS acquisition

**Advantages of Base UI:**

| Dimension | Base UI | Radix |
|-----------|---------|-------|
| Package structure | Single `@base-ui/react` | Per-component `@radix-ui/react-*` |
| Bundle size | ~35-40% lighter per component | Larger, distributed |
| Polymorphic API | `render` prop (explicit, predictable) | `asChild` + `Slot` |
| Maintenance | Active (MUI team, dedicated investment) | Slowing (post-WorkOS) |
| Advanced components | Native combobox, autocomplete, multi-select | Limited |
| LLM-friendliness | Single package, consistent render-prop pattern | Per-package fragmentation |

## Decision

Pareto will migrate to Base UI (`base-vega` preset). Migration is gradual, component by
component. Code work begins only after the 4 migration gates below are verified as resolved.

**New projects default to Base UI immediately** (`base-vega` preset). Standard:
`agent-os/standards/frontend/design-system-primitive.md`.

## Migration Gates (verify before touching code)

1. **Supabase UI**: compatible with Base UI mode (check registry JSON; `asChild` patterns resolved)
2. **Vercel AI Elements**: issue #383 resolved or an acceptable workaround is documented
3. **`buttonVariants` in Server Components**: issue #9428 resolved (Base UI Button no longer `"use client"`)
4. **cmdk/vaul/sonner**: no longer depend on Radix internally (or acceptable workaround exists)

## Fork Behavior (important for Pareto forks)

- **Forks created BEFORE code migration is tagged `base-ui-complete`**: use `radix-vega`.
  The source code is Radix; mixing presets would cause import mismatches.
- **Forks created AFTER `base-ui-complete` tag**: use `base-vega` (the new default).

## Consequences

- CLAUDE.md updated to remove "COSS UI incompatible" note. Re-evaluate COSS UI once migration
  completes (it is Base UI-based, which was the reason it was excluded).
- ADR-0036 superseded by this ADR.
- No immediate code changes. All current `radix-ui` code stays until migration is planned.

## Research Sources

- shadcn/ui January 2026 Base UI changelog: ui.shadcn.com/docs/changelog/2026-01-base-ui
- shadcnblocks: www.shadcnblocks.com/base-ui (5 visual styles for Base UI confirmed)
- basecn.dev: migration guide Radix → Base UI (render prop diffs, Positioner, Group)
- GitHub Discussion #9562: shadcn/ui migration guide
- PkgPulse: shadcn-ui vs Base UI vs Radix 2026
