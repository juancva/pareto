---
TITLE: Design System Overview
AI_CONTEXT: Load when understanding Blueprint's UI foundation, component library, theming, or design decisions. Entry point for all design system documentation.
DEPENDENCIES:
  - ./shadcn-ecosystem.md
  - ./tokens-and-theming.md
  - ./comparison-with-upstream.md
  - ./migration-notes.md
  - ./onboarding-brand-setup.md
  - ./third-party-registries.md
TECH: [frontend, domain]
---

# Design System Overview

> Last updated: 2026-03-29

## Foundation

Blueprint uses **shadcn/ui** as its design system foundation with the following configuration:

| Setting      | Current Value                              | Notes                                                                       |
| ------------ | ------------------------------------------ | --------------------------------------------------------------------------- |
| Style        | `radix-vega`                               | Current shadcn/ui format (migrated from `new-york` Dec 2025)                |
| Base color   | `stone`                                    | Warm neutral, replaces `neutral`. Ready for fork customization              |
| Color format | OKLCH                                      | Current standard. See [tokens](./tokens-and-theming.md)                     |
| Tailwind     | v4 (CSS-based config)                      | No `tailwind.config.ts`; everything in `globals.css` via `@theme inline {}` |
| Components   | 33 installed                               | Superset of the 7 in the upstream Supabase starter                          |
| Font         | `--font-sans`                              | Single font variable for heading + body                                     |
| Dark mode    | `next-themes` with `defaultTheme="system"` | CSS class strategy via `@custom-variant dark`                               |
| Icon library | Lucide                                     |                                                                             |
| Radius       | `0.5rem`                                   | Proportional scale: `* 0.6` (sm), `* 0.8` (md), `* 1.0` (lg)                |

## What is shadcn/ui?

shadcn/ui is a **component registry**, not a traditional UI library. Components are copied into your project via CLI (`pnpm dlx shadcn@latest add button`) and become your code to customize. There is no `npm install shadcn-ui` dependency.

**Key concepts:**

- **Components**: individual primitives (button, input, dialog, table)
- **Blocks**: composed page sections (dashboard, sidebar layout, auth page)
- **Presets**: visual style bundles that configure fonts, spacing, radius, and component code
- **Registry**: distribution system for components, blocks, hooks, and configs (supports third-party registries)
- **shadcn/create**: visual builder at [ui.shadcn.com/create](https://ui.shadcn.com/create) for generating custom presets

See [shadcn-ecosystem.md](./shadcn-ecosystem.md) for the full ecosystem map.

## Current State (Blueprint)

- **No brand colors.** The stone palette is the shadcn/ui default, ready for customization in each fork. Replace OKLCH values in `globals.css` `@theme inline {}` block to apply brand colors.
- **33 components installed:** alert, alert-dialog, avatar, badge, button, calendar, card, checkbox, command, dialog, dropdown-menu, empty, field, form, input, input-group (custom), label, pagination, popover, scroll-area, select, separator, sheet, skeleton, sonner, spinner, switch, table, tabs, textarea, toggle, toggle-group, tooltip, user-avatar (custom).
- **`components/ui/` is read-only.** Customize via props, `cn()`, CSS variables, or wrapper components. Never edit the generated source directly.

## shadcn/ui Evolved in Dec 2025 (Migration Complete)

The shadcn/ui ecosystem underwent a major update in December 2025 with CLI v4:

1. **"Default" style deprecated.** Only "new-york" remains (backward-compatible).
2. **5 new presets** replace the old 2-style system: Vega, Nova, Maia, Lyra, Mira.
3. **OKLCH color format** replaces HSL in new installations.
4. **`shadcn/create`** is now the recommended setup method (visual builder).
5. **Style field format changed:** from `"new-york"` to `"radix-vega"` (library + preset).
6. **New features:** MCP Server, Registry system, Skills, `shadcn migrate` command.

Blueprint has completed this migration (preset code `b1Z5tkzpI`). The project now uses the current format: `"style": "radix-vega"`, OKLCH colors, stone base. See [migration-notes.md](./migration-notes.md) for the migration history.

## Sub-documents

| Document                                                     | Purpose                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| [shadcn-ecosystem.md](./shadcn-ecosystem.md)                 | Full ecosystem: components, blocks, presets, create, CLI, registry, MCP, skills |
| [tokens-and-theming.md](./tokens-and-theming.md)             | CSS tokens reference, HSL vs OKLCH, customization guide                         |
| [comparison-with-upstream.md](./comparison-with-upstream.md) | Delta between Supabase starter and Blueprint                                    |
| [migration-notes.md](./migration-notes.md)                   | HSL to OKLCH, preset adoption, new components, downstream updates               |
| [onboarding-brand-setup.md](./onboarding-brand-setup.md)     | Fork customization guide: colors, fonts, logo                                   |
| [third-party-registries.md](./third-party-registries.md)     | Evaluation of shadcnblocks, Magic UI, ReUI, Aceternity, Cult UI, Origin UI      |

## Visual QA

| Platform | Skill | What it does |
|----------|-------|-------------|
| Web | `/visual-qa` + `/visual-qa-loop` + `/audit-ui-ux` | Headless browser screenshots at 3 viewports; 7-dimension scoring; iterative fix loop |
| Mobile | `/mobile-visual-qa` | iOS Simulator screenshots via `xcrun simctl` + Claude multimodal; 7 mobile dimensions; optional `--loop` NativeWind fix cycle |
