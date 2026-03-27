---
TITLE: Comparison with Upstream Supabase Starter
AI_CONTEXT: Load when understanding what Blueprint changed from the original Supabase Next.js starter template.
DEPENDENCIES:
  - ./README.md
TECH: [frontend, domain]
---

# Comparison with Upstream Supabase Starter

> Last updated: 2026-03-25
> Upstream: [vercel/next.js/examples/with-supabase](https://github.com/vercel/next.js/tree/canary/examples/with-supabase)

## Delta Table

| Aspect | Upstream Starter | Blueprint |
|--------|-----------------|-----------|
| **shadcn style** | `new-york`, neutral | Same (no changes) |
| **CSS tokens** | Default shadcn/ui HSL values | Same (no modifications to token values) |
| **Tailwind version** | v3 (`tailwind.config.ts`) | **v4** (`@theme {}` in `globals.css`, no config file) |
| **Dark mode config** | `darkMode: ["class"]` in `tailwind.config.ts` | `@custom-variant dark (&:is(.dark *))` (Tailwind v4 syntax) |
| **shadcn components** | 7 (badge, button, card, checkbox, dropdown-menu, input, label) | **28** (superset) |
| **Font** | Geist Sans | Same |
| **Theme provider** | `next-themes` (`defaultTheme="system"`) | Same |
| **Sidebar tokens** | Not included | Not included |
| **Extra UI deps** | None | sonner, cmdk, react-day-picker, react-hook-form, zod, additional Radix primitives |
| **Color format** | HSL | HSL (both legacy; new shadcn/ui uses OKLCH) |
| **`components.json` style field** | `"new-york"` | `"new-york"` (both legacy format; new is `"radix-vega"`) |

## What Blueprint Added (28 components vs 7)

Components present in Blueprint but not in the upstream starter:

alert, alert-dialog, avatar, calendar, command, dialog, form, pagination, popover, scroll-area, select, separator, sheet, skeleton, sonner, switch, table, tabs, textarea, tooltip, user-avatar (custom)

## What Blueprint Changed

1. **Tailwind v3 to v4**: removed `tailwind.config.ts`, moved all config to `globals.css` via `@theme {}` block. Token values remain identical.
2. **Dark mode syntax**: from v3 config option to v4 `@custom-variant` directive.
3. **Additional dependencies**: form handling (react-hook-form, zod), toast (sonner), command palette (cmdk), date picker (react-day-picker).

## What Blueprint Kept Unchanged

- All CSS token values (same HSL numbers for every token)
- Same base color (neutral)
- Same font (Geist Sans)
- Same `components.json` style and base color settings
- Same `next-themes` setup

## Both Are Now Legacy

Both the upstream starter and Blueprint use the pre-December 2025 shadcn/ui configuration:
- Style: `"new-york"` instead of `"radix-vega"`
- Color format: HSL instead of OKLCH
- Radius scale: `calc(var(--radius) - Npx)` instead of proportional `calc(var(--radius) * N)`
- No separate heading/body font tokens
- No sidebar tokens

See [migration-notes.md](./migration-notes.md) for the upgrade path.
