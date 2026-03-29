---
TITLE: Tokens and Theming Reference
AI_CONTEXT: Load when working with CSS tokens, customizing colors, or understanding the theming system. Contains current token values and the OKLCH standard.
DEPENDENCIES:
  - ./README.md
  - ./migration-notes.md
TECH: [frontend]
---

# Tokens and Theming

> Last updated: 2026-03-29

## Current Token Values (Blueprint)

Format: **OKLCH** (migrated 2026-03-29 from HSL legacy)

### Light Mode (`:root`)

| Token                      | OKLCH Value                  | Visual          | Purpose                    |
| -------------------------- | ---------------------------- | --------------- | -------------------------- |
| `--background`             | `oklch(1 0 0)`               | White           | Page background            |
| `--foreground`             | `oklch(0.147 0.004 49.25)`   | Near-black      | Primary text               |
| `--card`                   | `oklch(1 0 0)`               | White           | Card surfaces              |
| `--card-foreground`        | `oklch(0.147 0.004 49.25)`   | Near-black      | Card text                  |
| `--popover`                | `oklch(1 0 0)`               | White           | Popover/dropdown surfaces  |
| `--popover-foreground`     | `oklch(0.147 0.004 49.25)`   | Near-black      | Popover text               |
| `--primary`                | `oklch(0.488 0.243 264.376)` | Blue            | Primary buttons, badges    |
| `--primary-foreground`     | `oklch(0.97 0.014 254.604)`  | Off-white       | Text on primary            |
| `--secondary`              | `oklch(0.967 0.001 286.375)` | Light gray      | Secondary actions          |
| `--secondary-foreground`   | `oklch(0.21 0.006 285.885)`  | Near-black      | Text on secondary          |
| `--muted`                  | `oklch(0.97 0.001 106.424)`  | Light warm gray | Subtle backgrounds         |
| `--muted-foreground`       | `oklch(0.553 0.013 58.071)`  | Medium gray     | Descriptions, placeholders |
| `--accent`                 | `oklch(0.97 0.001 106.424)`  | Light warm gray | Hover/ghost states         |
| `--accent-foreground`      | `oklch(0.216 0.006 56.043)`  | Near-black      | Text on accent             |
| `--destructive`            | `oklch(0.577 0.245 27.325)`  | Red             | Error/delete actions       |
| `--destructive-foreground` | `oklch(0.985 0 0)`           | Off-white       | Text on destructive        |
| `--success`                | `oklch(0.696 0.17 162.48)`   | Green           | Success states             |
| `--success-foreground`     | `oklch(0.985 0 0)`           | Off-white       | Text on success            |
| `--warning`                | `oklch(0.75 0.183 76)`       | Amber           | Warning states             |
| `--warning-foreground`     | `oklch(0.145 0 0)`           | Near-black      | Text on warning            |
| `--border`                 | `oklch(0.923 0.003 48.717)`  | Light gray      | Borders                    |
| `--input`                  | `oklch(0.923 0.003 48.717)`  | Light gray      | Input borders              |
| `--ring`                   | `oklch(0.709 0.01 56.259)`   | Medium gray     | Focus rings                |
| `--radius`                 | `0.625rem`                   |                 | Base border radius         |

### Dark Mode (`.dark`)

| Token                      | OKLCH Value                  | Visual            |
| -------------------------- | ---------------------------- | ----------------- |
| `--background`             | `oklch(0.147 0.004 49.25)`   | Near-black        |
| `--foreground`             | `oklch(0.985 0.001 106.423)` | Off-white         |
| `--card`                   | `oklch(0.216 0.006 56.043)`  | Dark surface      |
| `--card-foreground`        | `oklch(0.985 0.001 106.423)` | Off-white         |
| `--popover`                | `oklch(0.216 0.006 56.043)`  | Dark surface      |
| `--popover-foreground`     | `oklch(0.985 0.001 106.423)` | Off-white         |
| `--primary`                | `oklch(0.424 0.199 265.638)` | Blue              |
| `--primary-foreground`     | `oklch(0.97 0.014 254.604)`  | Off-white         |
| `--secondary`              | `oklch(0.274 0.006 286.033)` | Dark gray         |
| `--secondary-foreground`   | `oklch(0.985 0 0)`           | Off-white         |
| `--muted`                  | `oklch(0.268 0.007 34.298)`  | Dark warm gray    |
| `--muted-foreground`       | `oklch(0.709 0.01 56.259)`   | Medium gray       |
| `--accent`                 | `oklch(0.268 0.007 34.298)`  | Dark warm gray    |
| `--accent-foreground`      | `oklch(0.985 0.001 106.423)` | Off-white         |
| `--destructive`            | `oklch(0.704 0.191 22.216)`  | Red               |
| `--destructive-foreground` | `oklch(0.985 0 0)`           | Off-white         |
| `--success`                | `oklch(0.72 0.17 162.48)`    | Green             |
| `--success-foreground`     | `oklch(0.985 0 0)`           | Off-white         |
| `--warning`                | `oklch(0.8 0.183 76)`        | Amber             |
| `--warning-foreground`     | `oklch(0.145 0 0)`           | Near-black        |
| `--border`                 | `oklch(1 0 0 / 10%)`         | Translucent white |
| `--input`                  | `oklch(1 0 0 / 15%)`         | Translucent white |
| `--ring`                   | `oklch(0.553 0.013 58.071)`  | Medium gray       |

### Sidebar Tokens

Both light and dark values are defined. Used by the Sidebar component.

| Token                          | Light                        | Dark                         |
| ------------------------------ | ---------------------------- | ---------------------------- |
| `--sidebar`                    | `oklch(0.985 0.001 106.423)` | `oklch(0.216 0.006 56.043)`  |
| `--sidebar-foreground`         | `oklch(0.147 0.004 49.25)`   | `oklch(0.985 0.001 106.423)` |
| `--sidebar-primary`            | `oklch(0.546 0.245 262.881)` | `oklch(0.623 0.214 259.815)` |
| `--sidebar-primary-foreground` | `oklch(0.97 0.014 254.604)`  | `oklch(0.97 0.014 254.604)`  |
| `--sidebar-accent`             | `oklch(0.97 0.001 106.424)`  | `oklch(0.268 0.007 34.298)`  |
| `--sidebar-accent-foreground`  | `oklch(0.216 0.006 56.043)`  | `oklch(0.985 0.001 106.423)` |
| `--sidebar-border`             | `oklch(0.923 0.003 48.717)`  | `oklch(1 0 0 / 10%)`         |
| `--sidebar-ring`               | `oklch(0.709 0.01 56.259)`   | `oklch(0.553 0.013 58.071)`  |

### Chart Colors

| Token       | Light                        | Dark                         |
| ----------- | ---------------------------- | ---------------------------- |
| `--chart-1` | `oklch(0.809 0.105 251.813)` | `oklch(0.809 0.105 251.813)` |
| `--chart-2` | `oklch(0.623 0.214 259.815)` | `oklch(0.623 0.214 259.815)` |
| `--chart-3` | `oklch(0.546 0.245 262.881)` | `oklch(0.546 0.245 262.881)` |
| `--chart-4` | `oklch(0.488 0.243 264.376)` | `oklch(0.488 0.243 264.376)` |
| `--chart-5` | `oklch(0.424 0.199 265.638)` | `oklch(0.424 0.199 265.638)` |

## Semantic Token Pairs

Every surface token has a paired `-foreground` token. The pattern:

```
bg-{token}      → surface color
text-{token}-foreground → text on that surface
```

| Pair                                     | When to use                                    |
| ---------------------------------------- | ---------------------------------------------- |
| `background` / `foreground`              | Page shell, sections, body text                |
| `card` / `card-foreground`               | Elevated surfaces (cards, panels)              |
| `popover` / `popover-foreground`         | Floating elements (menus, tooltips, dropdowns) |
| `primary` / `primary-foreground`         | High-emphasis actions (CTAs, selected states)  |
| `secondary` / `secondary-foreground`     | Lower-emphasis actions                         |
| `muted` / `muted-foreground`             | Subtle backgrounds, descriptions, placeholders |
| `accent` / `accent-foreground`           | Hover states, interactive highlights           |
| `destructive` / `destructive-foreground` | Error, delete, danger actions                  |
| `success` / `success-foreground`         | Confirmation, completed states                 |
| `warning` / `warning-foreground`         | Caution, at-risk states                        |

**Standalone tokens (no pair):**

- `border`: card edges, separators
- `input`: form control borders
- `ring`: focus indicators

## Radius Scale

Current Blueprint scale (proportional, `@theme inline`):

```css
--radius-sm: calc(var(--radius) * 0.6); /* ~0.375rem */
--radius-md: calc(var(--radius) * 0.8); /* ~0.5rem */
--radius-lg: var(--radius); /* 0.625rem (base) */
--radius-xl: calc(var(--radius) * 1.4); /* ~0.875rem */
--radius-2xl: calc(var(--radius) * 1.8); /* ~1.125rem */
--radius-3xl: calc(var(--radius) * 2.2); /* ~1.375rem */
--radius-4xl: calc(var(--radius) * 2.6); /* ~1.625rem */
```

Base token (`--radius: 0.625rem`) lives in `:root`. The full scale is derived in `@theme inline`.

## HSL vs OKLCH

| Aspect                | HSL (legacy)                                   | OKLCH (current)                                  |
| --------------------- | ---------------------------------------------- | ------------------------------------------------ |
| Format                | `hue saturation% lightness%`                   | `lightness chroma hue`                           |
| Example               | `0 0% 9%`                                      | `oklch(0.205 0 0)`                               |
| Perceptual uniformity | No (50% lightness looks different across hues) | Yes (same lightness = same perceived brightness) |
| Color manipulation    | Inconsistent results                           | Predictable adjustments                          |
| Browser support       | Universal                                      | All modern browsers (2024+)                      |
| shadcn/ui status      | Legacy (still works)                           | Standard for all new installations               |

**Migration impact:** Purely a token value format change. CSS variable names are unchanged. Components use `bg-primary` (not `bg-[oklch(...)]`), so the format of the underlying value does not affect component code.

## Tailwind v4 Integration

Blueprint uses Tailwind v4's CSS-native approach. Token mapping lives in `globals.css`:

```css
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-primary: var(--primary);
  /* ... */
}
```

The `@theme inline` directive (note: `inline`, not `@theme {}`) bridges CSS variables to Tailwind utility classes (`bg-background`, `text-foreground`). Because tokens now store the full OKLCH string, no `oklch()` wrapper is needed in the `@theme` block -- the raw `var(--X)` reference is sufficient.

## Adding Custom Tokens

To add a custom token (e.g., `--brand`):

```css
/* 1. Define the variable in both themes */
:root {
  --brand: oklch(0.55 0.2 270);
  --brand-foreground: oklch(0.97 0.01 270);
}
.dark {
  --brand: oklch(0.45 0.18 270);
  --brand-foreground: oklch(0.97 0.01 270);
}

/* 2. Expose to Tailwind via @theme inline */
@theme inline {
  --color-brand: var(--brand);
  --color-brand-foreground: var(--brand-foreground);
}
```

Usage: `bg-brand text-brand-foreground`

**Existing custom tokens added to Blueprint:**

- `--success` / `--success-foreground`: confirmation states (ADR-0030)
- `--warning` / `--warning-foreground`: caution states (ADR-0030)
