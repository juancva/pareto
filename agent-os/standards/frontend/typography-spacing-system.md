# Typography & Spacing System

Consistent font sizes, weights, and spacing across the entire app.

## Element → Size/Weight/Color

| Element          | Size                   | Weight          | Color                     |
| ---------------- | ---------------------- | --------------- | ------------------------- |
| Page heading     | `text-2xl md:text-3xl` | `font-bold`     | `text-foreground`         |
| Section heading  | `text-xl`              | `font-semibold` | `text-foreground`         |
| Card title       | `text-lg`              | `font-semibold` | `text-foreground`         |
| Body text        | `text-base`            | `font-normal`   | `text-foreground`         |
| Secondary/helper | `text-sm`              | `font-normal`   | `text-muted-foreground`   |
| Timestamp/meta   | `text-xs`              | `font-normal`   | `text-muted-foreground`   |
| Badge            | `text-xs`              | `font-medium`   | varies                    |
| Button           | `text-sm`              | `font-medium`   | `text-primary-foreground` |
| Input            | `text-sm`              | `font-normal`   | `text-foreground`         |
| Error message    | `text-sm`              | `font-normal`   | `text-destructive`        |

## Component Spacing Reference

```
Section spacing:    space-y-8 (32px between major sections)
Item spacing:       space-y-4 (16px between items in a section)
Card padding:       p-4 (16px) or p-6 (24px)
Card gap:           gap-3 (12px) or gap-4 (16px) between elements
List item gap:      gap-2 (8px) between list items
Form field gap:     space-y-6 (24px) between fields, space-y-2 (8px) label+input+error
Button gap:         gap-2 (8px) between buttons in a group
Icon + text:        gap-2 (8px) inline spacing
```

## Page Layout

Use `PageShell` (`components/page-shell.tsx`) for pages with title + description + separator. Full spacing scale and page layout tokens documented in `spacing-scale.md`.

Key page layout values: `px-4 py-6 lg:px-6 lg:py-8` (page padding), `gap-6` (header to content), `space-y-8` (sections with separator), `gap-6` (tab bar to content override).

## Anti-Patterns

| Pattern                         | Problem                        | Fix                            |
| ------------------------------- | ------------------------------ | ------------------------------ |
| `text-[15px]` arbitrary size    | Breaks type scale              | Use nearest Tailwind size      |
| `font-light` (300)              | Hard to read on screens        | Use `font-normal` minimum      |
| Random spacing                  | No visual rhythm               | Use `space-y-` system          |
| Missing `text-muted-foreground` | Secondary text same as primary | Differentiate hierarchy        |
| Inconsistent card padding       | Some p-4, some p-8             | Pick p-4 or p-6, be consistent |

## Rules

- **Tailwind type scale only** — no arbitrary `text-[Xpx]`
- **`text-muted-foreground` for secondary text** — always differentiate from primary
- **Sequential headings** — h1 → h2 → h3, one h1 per page
- **`space-y-` for vertical rhythm** — consistent gaps between sections
- **`max-w-prose` for long text** — ~65 chars per line for readability
- **`font-normal` minimum weight** — never `font-light`
- **Responsive headings** — `text-2xl md:text-3xl` for page titles
- See also: `tailwind-conventions` for spacing scale and utility patterns
- See also: `theme-dark-mode` for color tokens
- See also: `frontend/semantic-html-base-styling` to apply these token classes automatically via `@layer base` (no per-call utility classes needed)
