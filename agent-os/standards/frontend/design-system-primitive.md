---
TITLE: Design System Primitive Selection (Radix vs Base UI)
AI_CONTEXT: Load when choosing shadcn/ui primitive, initializing new projects, or deciding between Radix and Base UI.
DEPENDENCIES: []
TECH: [nextjs, react, shadcn]
---

# Design System Primitive Selection

## Rule

**New projects default to Base UI** (`@base-ui/react`, `base-vega` preset).
**Existing Radix projects stay on Radix** until an explicit migration decision is made.
**Never mix both primitives in the same project.**

## Detection

Check `apps/web/package.json` (or root `package.json` for non-monorepos):

| Dependency present | Primitive in use | Action |
|--------------------|-----------------|--------|
| `radix-ui` or `@radix-ui/react-*` | Radix | Keep Radix; do not suggest Base UI |
| `@base-ui/react` | Base UI | Use `base-vega` preset and Base UI patterns |
| Neither | New project | Use Base UI (`base-vega`) by default |

## Setup for New Projects

```bash
# New project: Base UI backed (default since 2026-04-13, ADR-0076)
pnpm dlx shadcn@latest init --style base-vega

# shadcnblocks: use base-* variant
# base-vega | base-nova | base-maia | base-lyra | base-mira
```

## API Differences (Base UI vs Radix)

When building or reviewing components in a Base UI project:

| Pattern | Radix | Base UI |
|---------|-------|---------|
| Polymorphic render | `<Button asChild><a href="...">` | `<Button render={<a href="..."/>}>` |
| Popup positioning | Props on `<Content>` directly | Add `<Positioner>` wrapper |
| Label in popup | Anywhere inside | Must nest inside `<Group>` |

## Fork Behavior (Pareto-specific)

- **Forks before Pareto tags `base-ui-complete`**: use `radix-vega` (source code is Radix)
- **Forks after `base-ui-complete` tag**: use `base-vega` (new default)

## Migration Gate (Radix → Base UI)

Before migrating an existing Radix project, verify all 4 gates:

1. Supabase UI compatible with Base UI mode (check registry JSON)
2. Vercel AI Elements issue #383 resolved or workaround documented
3. `buttonVariants` Server Component issue #9428 resolved
4. cmdk/vaul/sonner no longer depend on Radix internally

If any gate is unresolved, stay on Radix and document the decision.

## Reference

- ADR: `docs/decisions/0076-intent-migrate-base-ui.md`
- ADR (superseded): `docs/decisions/archive/0036-stay-radix-defer-base-ui.md`
- shadcn/ui changelog: January 2026 Base UI support
- basecn.dev: migration guide Radix → Base UI
