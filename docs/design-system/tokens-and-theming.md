---
TITLE: Tokens and Theming Reference
AI_CONTEXT: Load when working with CSS tokens, customizing colors, or understanding the theming system. Contains current token values and the new OKLCH standard.
DEPENDENCIES:
  - ./README.md
  - ./migration-notes.md
TECH: [frontend]
---

# Tokens and Theming

> Last updated: 2026-03-25

## Current Token Values (Blueprint)

Format: **HSL** (legacy). New shadcn/ui installations use OKLCH.

### Light Mode (`:root`)

| Token | HSL Value | Visual | Purpose |
|-------|-----------|--------|---------|
| `--background` | `0 0% 100%` | White | Page background |
| `--foreground` | `0 0% 3.9%` | Near-black | Primary text |
| `--card` | `0 0% 100%` | White | Card surfaces |
| `--card-foreground` | `0 0% 3.9%` | Near-black | Card text |
| `--popover` | `0 0% 100%` | White | Popover/dropdown surfaces |
| `--popover-foreground` | `0 0% 3.9%` | Near-black | Popover text |
| `--primary` | `0 0% 9%` | Near-black | Primary buttons, badges |
| `--primary-foreground` | `0 0% 98%` | Off-white | Text on primary |
| `--secondary` | `0 0% 96.1%` | Light gray | Secondary actions |
| `--secondary-foreground` | `0 0% 9%` | Near-black | Text on secondary |
| `--muted` | `0 0% 96.1%` | Light gray | Subtle backgrounds |
| `--muted-foreground` | `0 0% 45.1%` | Medium gray | Descriptions, placeholders |
| `--accent` | `0 0% 96.1%` | Light gray | Hover/ghost states |
| `--accent-foreground` | `0 0% 9%` | Near-black | Text on accent |
| `--destructive` | `0 84.2% 60.2%` | Red | Error/delete actions |
| `--destructive-foreground` | `0 0% 98%` | Off-white | Text on destructive |
| `--border` | `0 0% 89.8%` | Light gray | Borders |
| `--input` | `0 0% 89.8%` | Light gray | Input borders |
| `--ring` | `0 0% 3.9%` | Near-black | Focus rings |
| `--radius` | `0.5rem` | | Base border radius |

### Dark Mode (`.dark`)

| Token | HSL Value | Visual |
|-------|-----------|--------|
| `--background` | `0 0% 3.9%` | Near-black |
| `--foreground` | `0 0% 98%` | Off-white |
| `--primary` | `0 0% 98%` | Off-white |
| `--primary-foreground` | `0 0% 9%` | Near-black |
| `--secondary` | `0 0% 14.9%` | Dark gray |
| `--muted` | `0 0% 14.9%` | Dark gray |
| `--muted-foreground` | `0 0% 63.9%` | Medium gray |
| `--border` | `0 0% 14.9%` | Dark gray |
| `--ring` | `0 0% 83.1%` | Light gray |

### Chart Colors

| Token | Light | Dark |
|-------|-------|------|
| `--chart-1` | `12 76% 61%` | `220 70% 50%` |
| `--chart-2` | `173 58% 39%` | `160 60% 45%` |
| `--chart-3` | `197 37% 24%` | `30 80% 55%` |
| `--chart-4` | `43 74% 66%` | `280 65% 60%` |
| `--chart-5` | `27 87% 67%` | `340 75% 55%` |

## Semantic Token Pairs

Every surface token has a paired `-foreground` token. The pattern:

```
bg-{token}      → surface color
text-{token}-foreground → text on that surface
```

| Pair | When to use |
|------|-------------|
| `background` / `foreground` | Page shell, sections, body text |
| `card` / `card-foreground` | Elevated surfaces (cards, panels) |
| `popover` / `popover-foreground` | Floating elements (menus, tooltips, dropdowns) |
| `primary` / `primary-foreground` | High-emphasis actions (CTAs, selected states) |
| `secondary` / `secondary-foreground` | Lower-emphasis actions |
| `muted` / `muted-foreground` | Subtle backgrounds, descriptions, placeholders |
| `accent` / `accent-foreground` | Hover states, interactive highlights |
| `destructive` / `destructive-foreground` | Error, delete, danger actions |

**Standalone tokens (no pair):**
- `border`: card edges, separators
- `input`: form control borders
- `ring`: focus indicators

## Radius Scale

Current Blueprint scale (legacy `calc` approach):

```css
--radius-sm: calc(var(--radius) - 4px);  /* 0.1rem */
--radius-md: calc(var(--radius) - 2px);  /* 0.3rem */
--radius-lg: var(--radius);              /* 0.5rem (base) */
```

New shadcn/ui scale (proportional):

```css
--radius-sm:  calc(var(--radius) * 0.6);
--radius-md:  calc(var(--radius) * 0.8);
--radius-lg:  var(--radius);
--radius-xl:  calc(var(--radius) * 1.4);
--radius-2xl: calc(var(--radius) * 1.8);
--radius-3xl: calc(var(--radius) * 2.2);
--radius-4xl: calc(var(--radius) * 2.6);
```

## HSL vs OKLCH

| Aspect | HSL (current) | OKLCH (new standard) |
|--------|---------------|---------------------|
| Format | `hue saturation% lightness%` | `lightness chroma hue` |
| Example | `0 0% 9%` | `oklch(0.205 0 0)` |
| Perceptual uniformity | No (50% lightness looks different across hues) | Yes (same lightness = same perceived brightness) |
| Color manipulation | Inconsistent results | Predictable adjustments |
| Browser support | Universal | All modern browsers (2024+) |
| shadcn/ui status | Legacy (still works) | Standard for new installations |

**Migration impact:** Purely a token value format change. The CSS variable names stay the same. Components use `bg-primary` (not `bg-[hsl(...)]`), so the format of the underlying value does not affect component code.

## Tailwind v4 Integration

Blueprint uses Tailwind v4's CSS-native approach. Token mapping lives in `globals.css`:

```css
@theme {
  --color-background: hsl(var(--background));
  --color-foreground: hsl(var(--foreground));
  --color-primary: hsl(var(--primary));
  /* ... */
}
```

This bridges CSS variables to Tailwind utility classes (`bg-background`, `text-foreground`).

With OKLCH, the `hsl()` wrapper changes to `oklch()` (or raw values if the token already stores the full OKLCH string).

## Adding Custom Tokens

To add a custom token (e.g., `--warning`):

```css
/* 1. Define the variable */
:root {
  --warning: oklch(0.84 0.16 84);
  --warning-foreground: oklch(0.28 0.07 46);
}
.dark {
  --warning: oklch(0.41 0.11 46);
  --warning-foreground: oklch(0.99 0.02 95);
}

/* 2. Expose to Tailwind */
@theme inline {
  --color-warning: var(--warning);
  --color-warning-foreground: var(--warning-foreground);
}
```

Usage: `bg-warning text-warning-foreground`

## Missing Tokens (Not Yet Defined)

These tokens exist in the new shadcn/ui system but are not in Blueprint's `globals.css`:

| Token Set | Needed for | When to add |
|-----------|-----------|-------------|
| `--sidebar-*` | Sidebar component (admin portal) | Phase 1D (Admin) |
| Extended radius scale (`xl`, `2xl`, `3xl`, `4xl`) | Larger rounded elements | When migrating to new radius system |
| Separate heading/body font tokens | Different fonts for headings vs body | When onboarding brand setup (Phase 2C) |
