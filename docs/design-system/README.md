---
TITLE: Design System Overview
AI_CONTEXT: Load when understanding Pareto's UI foundation, component library, theming, or design decisions. Entry point for all design system documentation.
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

Pareto uses **shadcn/ui** as its design system foundation with the following configuration:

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

## Current State (Pareto)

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

Pareto has completed this migration (preset code `b1Z5tkzpI`). The project now uses the current format: `"style": "radix-vega"`, OKLCH colors, stone base. See [migration-notes.md](./migration-notes.md) for the migration history.

## Sub-documents

| Document                                                     | Purpose                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| [shadcn-ecosystem.md](./shadcn-ecosystem.md)                 | Full ecosystem: components, blocks, presets, create, CLI, registry, MCP, skills |
| [tokens-and-theming.md](./tokens-and-theming.md)             | CSS tokens reference, HSL vs OKLCH, customization guide                         |
| [comparison-with-upstream.md](./comparison-with-upstream.md) | Delta between Supabase starter and Pareto                                    |
| [migration-notes.md](./migration-notes.md)                   | HSL to OKLCH, preset adoption, new components, downstream updates               |
| [onboarding-brand-setup.md](./onboarding-brand-setup.md)     | Fork customization guide: colors, fonts, logo                                   |
| [third-party-registries.md](./third-party-registries.md)     | Evaluation of shadcnblocks, Magic UI, ReUI, Aceternity, Cult UI, Origin UI      |

## Component search order

**Always search in this order before building custom components:**

1. shadcn/ui (installed in `components/ui/`, read-only)
2. Supabase UI
3. Vercel AI Elements / AI SDK hooks
4. Magic UI
5. Custom (ask first before building)

Install via CLI only (`pnpm dlx shadcn@latest add <component>`). Never copy-paste component code.

## Composed components beyond shadcn

Wrappers built on top of `components/ui/` primitives, ready to drop in. Inventory: [`docs/architecture/technical-inventory/components.md`](../architecture/technical-inventory/components.md).

| Component | File | Use it for |
|---|---|---|
| `<RichTextEditor>` | `components/rich-text-editor.tsx` | **Any rich-text input.** Dynamic import (`ssr: false`) of `MinimalTiptapEditor` with skeleton loading. API: `<RichTextEditor content={html} onChange={(html) => ...} placeholder="..." editable={true} className="..." editorContentClassName="min-h-64 p-4" />`. Bundle cost (~3,500 lines + tiptap deps) loads only on routes that consume it. Drop into: blog drafts, product descriptions, comments, support tickets, internal notes, knowledge base, legal page editor (current consumer). |
| `<PageShell>` | `components/page-shell.tsx` | Standard `app/(app)/` page wrapper (handles padding, max-width, h1, description, separator). Avoids the `mx-auto flex w-full ... gap-* px-* py-*` repetition flagged by design-system-enforcement Check 6. |
| `<DataTablePagination>` / `<CursorPagination>` | `components/data-table/` | Pagination footers for offset (admin tables) and cursor (feeds) flows. Margin-free per Check 6; parent uses `flex flex-col gap-4`. |
| `<UserAvatar>` | `components/ui/user-avatar.tsx` | shadcn Avatar wrapper that handles fallback initials + cache-busting on URL change. |
| `<ColorPicker>` | `components/color-picker.tsx` | Hex picker (`react-colorful` + Popover) with focus-guarded external value sync (Check 23). |

Search order before building custom: shadcn primitive -> composed component above -> Supabase UI -> Vercel AI Elements -> Magic UI -> custom (with `/find-ui-components` evidence + user approval).

## UI/UX pipeline

`/ux-patterns` > `/find-ui-components` > `/design-first-ui` > `/frontend-review` + design-reviewer > `/visual-qa` (single) / `/visual-qa-loop` (fix+revalidate) > `/web-qa`

Single screen audit: `/visual-design-audit`. Whole-app: `/ui-ux-review-loop`.

## Rules

- Semantic tokens only (`bg-background`, `text-foreground`, `text-muted-foreground`). Never hardcoded colors.
- Dark mode: CSS vars + `next-themes` (`defaultTheme="system"`). Use `dark:` variants, never conditional render.
- Sidebar = global nav. Tabs = section. Sub-items = data lists.
- Spacing: 8px grid, `PageShell`, gap over space-y.
- UI copy: sentence case for visible English. Standard: `frontend/ui-text-capitalization`.
- Marketing blocks: keep shadcnblocks file names; semantic aliases via `components/marketing/index.ts`.
- Preset: `radix-vega` (OKLCH); target `base-vega` (ADR-0076). Pre-migration forks: `b1Z5tkzpI` (blue/Radix) or `bIkeymG` (neutral).
- Standard: `frontend/design-system-primitive`.

## Self-validate (CRITICAL)

Never claim a CSS/UI fix done without capturing a screenshot (agent-browser headless or `/visual-qa`) and reading the PNG. Iterate up to 2x before escalating.

## Layout patterns

- Marketing pages: sticky-footer wrapper (`<div className="flex min-h-svh flex-col">` + `<main className="flex-1">`)
- Layout rhythm: navbar/footer `py-*` ratio 1:1 to 1:3 max. Standard: `frontend/marketing-layout-rhythm`.
- Tailwind v4 container: declare `@utility container { margin-inline: auto; width: 100%; max-width: ... }` in globals.css. Standard: `frontend/tailwind-v4-container`.

## Mobile design system

Mobile uses react-native-reusables + NativeWind + SafeAreaView + expo-router. All UI/UX skills are platform-aware: files in `apps/mobile/` and `.native.tsx` route to native checklist (`react-native-review-checklist`). Mobile visual QA: `/mobile-visual-qa` (xcrun + multimodal).

## Visual QA

| Platform | Skill | What it does |
|----------|-------|-------------|
| Web | `/visual-qa` + `/visual-qa-loop` + `/audit-ui-ux` | Headless browser screenshots at 3 viewports; 7-dimension scoring; iterative fix loop |
| Mobile | `/mobile-visual-qa` | iOS Simulator screenshots via `xcrun simctl` + Claude multimodal; 7 mobile dimensions; optional `--loop` NativeWind fix cycle |
