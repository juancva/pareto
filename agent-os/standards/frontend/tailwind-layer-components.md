---
name: Tailwind Layer Components
description: Use @layer components to define simple reusable CSS classes (.btn, .badge, .form-control) that complement CVA for low-variant components.
domain: frontend
tech: [nextjs, tailwind, css]
status: accepted
---

# Tailwind Layer Components

Use `@layer components` in `globals.css` to define reusable class names for UI patterns
that appear in many places but do not need CVA's multi-variant logic.

CVA is the right tool for components with 3+ variant axes (color, size, state). For
simpler patterns (a single badge style, a consistent form label, a text link style),
a plain `@layer components` entry reduces className verbosity without introducing a
JavaScript dependency.

Source: synthesis.md ST-08 (build-new reverse engineering, 2026-05-23).
Pattern observed in build-new `app/frontend/styles/design-system.css`.

## When to Use Each Approach

| Component type | Use |
|----------------|-----|
| 1 variant axis (just color OR just size) | `@layer components` |
| 2+ variant axes (color + size + state) | CVA |
| Platform component from shadcn/ui | Use as-is (never re-wrap) |
| Complex compound behavior | Compound component pattern |

## Pattern

```css
/* apps/web/app/globals.css */

@layer components {
  /* Text links outside of navigation (navigation always has explicit classes) */
  .text-link {
    @apply text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring;
  }

  /* Form control: consistent padding and border for inputs not covered by shadcn */
  .form-control {
    @apply flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50;
  }

  /* Simple status badge (no color variants needed beyond semantic intent) */
  .badge-outline {
    @apply inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium;
  }

  /* Section divider with label */
  .section-divider {
    @apply relative flex items-center gap-3 text-xs text-muted-foreground;
  }
  .section-divider::before,
  .section-divider::after {
    @apply flex-1 border-t border-border content-[''];
  }
}
```

## When NOT to Use @layer components

Do not recreate what shadcn/ui already ships. The `Button`, `Badge`, `Input`, and
`Label` shadcn components cover the common cases. Use `@layer components` only for
patterns that appear in content or layout but do not have a shadcn equivalent.

```tsx
// BAD: recreating Button in @layer components
// .btn-primary { @apply bg-primary text-primary-foreground ...; }

// GOOD: use shadcn Button directly
<Button variant="default">Submit</Button>

// GOOD: use @layer components for a content-area pattern without a shadcn equivalent
<span className="badge-outline">New</span>
```

## CSS Layer Order (Tailwind v4)

In Tailwind v4, layers follow this cascade order (lowest to highest specificity):

```
@layer theme       (CSS custom properties: colors, fonts, spacing)
@layer base        (element resets and base semantic styles)
@layer components  (reusable class patterns: THIS standard)
@layer utilities   (utility classes: always win)
```

A utility class always overrides a component class. This means:

```tsx
// The text-red-500 utility overrides the .text-link component class
<a className="text-link text-red-500">Error link</a>
```

This is intentional and expected behavior.

## Rules

- Use `@layer components` for patterns that appear in 3+ places with identical styling.
- Prefer CVA when variants exist. `@layer components` is for zero-variant or single-state patterns.
- Never put component classes in `@layer utilities`. Utilities should remain single-property.
- Semantic tokens only (`text-primary`, `border-input`). Never hardcode colors.
- Keep all `@layer components` entries in `globals.css`, not in component files. This is the single source of truth for shared CSS patterns.
- Document each class with a one-line comment explaining its intended use.
- See also: `frontend/tailwind-design-tokens` for the token system these classes reference.
- See also: `frontend/semantic-html-base-styling` for `@layer base` element defaults.
- See also: `frontend/component-patterns` for component composition in TypeScript/TSX.
