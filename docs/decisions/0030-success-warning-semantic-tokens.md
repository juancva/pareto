---
status: accepted
date: 2026-03-28
---

# ADR-0030: Add success and warning semantic tokens to design system

## Context

shadcn/ui ships with `destructive` as the only status color token. Password strength meters, requirement checklists, and other status indicators need "success" (green) and "warning" (amber) colors. Without semantic tokens, developers hardcode Tailwind palette colors (`bg-amber-500`, `bg-emerald-600`), which breaks theme customization for forks.

## Decision

Add `--success`, `--success-foreground`, `--warning`, `--warning-foreground` CSS variables to `globals.css` (both `:root` and `.dark` themes), registered in the `@theme` block. Use `bg-success`, `text-success`, `bg-warning`, `text-warning` in components.

The `design-system-enforcement` rule now requires: if a needed color has no semantic token, create the token first. No hardcoded palette colors with comments as exceptions.

## Consequences

- Forks can customize success/warning colors via CSS variables (same as primary, destructive)
- All status indicators use themeable tokens
- The "exception with comment" escape hatch in the design system enforcement rule is closed
- Sub-agent dispatch prompts must include the semantic tokens instruction
