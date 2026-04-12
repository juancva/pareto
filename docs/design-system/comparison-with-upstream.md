---
TITLE: Comparison with Upstream Supabase Starter
AI_CONTEXT: Load when understanding what Blueprint changed from the original Supabase Next.js starter template.
DEPENDENCIES:
  - ./README.md
TECH: [frontend, domain]
---

# Comparison with Upstream Supabase Starter

> Last updated: 2026-03-29
> Upstream: [vercel/next.js/examples/with-supabase](https://github.com/vercel/next.js/tree/canary/examples/with-supabase)

## Delta Table

| Aspect                            | Upstream Starter                                               | Blueprint                                                                        |
| --------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **shadcn style**                  | `new-york`, neutral                                            | **`radix-vega`**, stone (migrated Dec 2025)                                      |
| **CSS tokens**                    | Default shadcn/ui HSL values                                   | **OKLCH** format, stone base color                                               |
| **Tailwind version**              | v3 (`tailwind.config.ts`)                                      | **v4** (`@theme inline {}` in `globals.css`, no config file)                     |
| **Dark mode config**              | `darkMode: ["class"]` in `tailwind.config.ts`                  | `@custom-variant dark (&:is(.dark *))` (Tailwind v4 syntax)                      |
| **shadcn components**             | 7 (badge, button, card, checkbox, dropdown-menu, input, label) | **28** (superset)                                                                |
| **Font**                          | Geist Sans                                                     | `--font-sans` (variable name changed in v4 migration)                            |
| **Theme provider**                | `next-themes` (`defaultTheme="system"`)                        | Same                                                                             |
| **Sidebar tokens**                | Not included                                                   | **Defined (8 tokens)**                                                           |
| **Extra UI deps**                 | None                                                           | sonner, cmdk, react-day-picker, react-hook-form, zod, unified `radix-ui` package |
| **Color format**                  | HSL                                                            | **OKLCH** (Blueprint is ahead of upstream on this)                               |
| **`components.json` style field** | `"new-york"` (legacy)                                          | **`"radix-vega"`** (current format)                                              |

## What Blueprint Added (33 components vs 7)

Components present in Blueprint but not in the upstream starter:

alert, alert-dialog, avatar, calendar, command, dialog, form, input-group (custom), pagination, popover, scroll-area, select, separator, sheet, skeleton, sonner, switch, table, tabs, textarea, tooltip, user-avatar (custom)

## What Blueprint Changed

1. **Tailwind v3 to v4**: removed `tailwind.config.ts`, moved all config to `globals.css` via `@theme inline {}` block.
2. **Dark mode syntax**: from v3 config option to v4 `@custom-variant` directive.
3. **shadcn preset migration**: from legacy `new-york/HSL/neutral` to current `radix-vega/OKLCH/stone` (preset code `b1Z5tkzpI`).
4. **Radius scale**: from `calc(var(--radius) - Npx)` to proportional `calc(var(--radius) * N)`.
5. **Radix consolidation**: from individual `@radix-ui/*` packages to unified `radix-ui` package.
6. **Additional dependencies**: form handling (react-hook-form, zod), toast (sonner), command palette (cmdk), date picker (react-day-picker).

## What Blueprint Kept Unchanged

- Same `next-themes` setup (`defaultTheme="system"`)
- Same dark mode CSS class strategy
- Same component customization approach (props, `cn()`, CSS variables, wrappers)

## Blueprint Is Now Ahead of Upstream

As of 2026-03-29, Blueprint has completed the migration to current shadcn/ui conventions. The upstream Supabase starter still uses the legacy configuration:

- Upstream: style `"new-york"`, HSL colors, neutral base, `calc(var(--radius) - Npx)` radius
- Blueprint: style `"radix-vega"`, OKLCH colors, stone base, proportional `calc(var(--radius) * N)` radius

See [migration-notes.md](./migration-notes.md) for the migration history.
