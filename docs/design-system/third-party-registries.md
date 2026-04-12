---
TITLE: Third-Party Component Registries Evaluation
AI_CONTEXT: Load when evaluating third-party UI component libraries, deciding whether to use external registries, or expanding the component search order.
DEPENDENCIES:
  - ./README.md
  - ./shadcn-ecosystem.md
TECH: [frontend]
---

# Third-Party Component Registries

> Last updated: 2026-04-03
> Status: Research complete. No libraries adopted yet. Decisions pending.

## Context

shadcn/ui's registry system allows third-party libraries to distribute components installable via `shadcn add @namespace/component`. This evaluation covers libraries that complement the official shadcn/ui components and blocks.

## Evaluation Summary

| Library                  | Components     | Free?        | Registry Install | New Preset Compat           | Best For                         | Priority   |
| ------------------------ | -------------- | ------------ | ---------------- | --------------------------- | -------------------------------- | ---------- |
| **ReUI**                 | 1,003 patterns | Yes (base)   | Partial          | Confirmed (all 5)           | App UI, dashboards, data grids   | High       |
| **shadcnblocks**         | 1,423 blocks   | Limited free | Yes              | Confirmed (Radix + Base UI) | Marketing pages, landing pages   | Medium     |
| **Magic UI**             | 150+           | Yes (core)   | Yes              | Likely                      | Animated effects, hero sections  | Medium     |
| **Aceternity UI**        | 200+           | Yes (core)   | Yes              | Likely                      | Cinematic marketing pages        | Low-Medium |
| **Cult UI**              | 67+            | Yes (core)   | Yes (`@cult-ui`) | Likely (TW v4)              | Tasteful animations, AI patterns | Low        |
| **Origin UI / coss.com** | 473            | Yes          | Unclear          | Likely (Base UI)            | Base UI-first development        | Watch      |

## Detailed Evaluations

### ReUI (reui.io)

**What:** 1,003+ UI patterns built with shadcn/ui primitives, shown inside realistic dashboard layouts.

**Key differentiator:** The only library that **explicitly confirms compatibility with all 5 new shadcn presets** (Vega, Nova, Maia, Lyra, Mira). Supports both Radix UI and Base UI.

**Covers:** Data Grid, Filters, File Upload, Kanban, Sortable, complex forms. These are the app-UI patterns that official shadcn blocks do not ship.

**Pricing:** Free base tier (1,003 patterns). Pro tier pricing not publicly disclosed.

**Install:** Integrates with shadcn projects. `@reui` namespace in registry.

**Pros:**

- Largest free pattern library
- Preset-compatible (verified)
- Fills the gap between shadcn primitives and real app UI
- Dual Radix/Base UI support
- Patterns shown in context (not isolated demos)

**Cons:**

- Pro pricing not transparent
- "Patterns" are compositions (copy-paste), not always single-command installable
- Keenthemes (commercial company) backing

**Blueprint verdict:** High priority. Directly serves Blueprint's target app types (SaaS, admin dashboards, CRMs). Evaluate for component search order tier 5.

---

### shadcnblocks (shadcnblocks.com)

**What:** 1,423 pre-built page blocks and 1,189 components for marketing and app pages.

**Categories:** Hero (182), Feature (274), Pricing (37), Gallery, Dashboard, E-commerce, Auth, and 70+ more categories.

**Pricing:** Free tier (limited blocks). Pro $149 one-time. Premium $299 (includes Figma Kit v2 (Mar 2026) + Admin Kit). Team $599.

**Install:** CLI-installable via shadcn registry.

**Maintenance:** Active (approximately 50 new blocks/month, approximately 3,000 downloads/day).

**Pros:**

- Most comprehensive block library
- CLI-installable
- Active development
- Covers every marketing page category

**Cons:**

- Best content is paid ($149+)
- Adds cost per fork/developer
- Primary value is marketing pages, not app UI

**February 2026 update:** shadcnblocks now supports Base UI as a drop-in alternative to Radix (`base-vega` and all Base UI presets). Same visual styles, different primitives underneath. The CLI auto-converts `asChild` to Base UI's `render` prop. Blueprint stays on `radix-vega` (ADR-0036); no action needed.

**March 2026 update:** Figma Kit v2 released (included in Premium tier). All shadcn/ui components rebuilt with Figma variables (light/dark mode). 500+ Pro blocks with responsive variants (desktop, tablet, mobile).

**Notable free blocks for app UI:**

| Block              | Install                                          | Use case                                                                                                         |
| ------------------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Settings Profile 1 | `npx shadcn add @shadcnblocks/settings-profile1` | Profile form with avatar upload, Full Name/Username/Email/Bio fields. Good reference for account settings pages. |

**Blueprint verdict:** Medium priority. Valuable for forks that need marketing/landing pages. The free settings/profile blocks are also useful as starting points for app UI pages. Not essential for the boilerplate itself (Blueprint builds apps, not marketing sites). Consider recommending in fork setup guide.

---

### Magic UI (magicui.design)

**What:** 150+ free animated components built on Tailwind + Framer Motion.

**Components:** Meteor showers, aurora backgrounds, animated gradients, typing effects, shimmer buttons, orbiting circles, number tickers, animated cards.

**Pricing:** Free (core 150+ components). Pro $199 one-time (50+ sections, 9+ templates).

**Install:** shadcn registry listed. `shadcn add @magicui/component-name`.

**Pros:**

- Go-to for animated effects
- Free tier is genuinely useful
- Good companion for hero sections and marketing pages

**Cons:**

- Framer Motion adds bundle weight
- Can feel "AI startup template" if overused
- Not suited for app UI (forms, tables, dashboards)
- Pro templates are narrow (AI startup, developer tools)

**Blueprint verdict:** Medium priority. Include in design system search order for animated/marketing use cases. Use selectively, not as a dependency. Recommend for forks targeting consumer products with premium marketing sites.

---

### Aceternity UI (ui.aceternity.com)

**What:** 200+ free animated components with cinematic effects. Spotlight, parallax, 3D cards, hero sections.

**Pricing:** Free (200+ components). Pro $199 one-time (100+ blocks, 30+ templates).

**Install:** shadcn CLI 3.0 compatible.

**Pros:**

- Largest free animated component library
- More visually impressive than Magic UI
- Widely used in production

**Cons:**

- Strong visual identity ("Aceternity-coded" is recognizable)
- Heavy GPU usage on some effects
- Primarily marketing-page oriented
- Not suitable for app UI

**Blueprint verdict:** Low-medium priority. Situational: excellent for SaaS marketing sites, not for app dashboards. Lower priority than Magic UI for general-purpose due to strong visual identity.

---

### Cult UI (cult-ui.com)

**What:** 67+ animated components with AI code generation integration. Explicitly supports Tailwind v4.

**Install:** `npx shadcn@beta add @cult-ui/component-name`. Registry at `cult-ui.com/r/{name}.json`.

**Pros:**

- Tasteful animations (less "flashy" than Aceternity)
- Clean `@cult-ui` registry namespace
- Tailwind v4 support confirmed
- AI generation integration

**Cons:**

- Small component count (67)
- Pro pricing not transparent
- Smaller community

**Blueprint verdict:** Low priority. Niche but interesting. Worth monitoring. Not a priority for Blueprint's current state.

---

### Origin UI / coss.com/ui

**What:** 473 components, recently rebranded from originui.com to coss.com/ui. Positioned as "built for developers and AI" on Base UI foundations.

**Pros:**

- Free and open source
- Large component count
- Base UI alignment (matches shadcn's new dual-library direction)
- "Built for AI" documentation

**Cons:**

- Mid-research rebrand is a stability risk
- No confirmed shadcn CLI install
- Less community visibility

**Blueprint verdict:** Watch, do not adopt yet. Revisit in 3-6 months once coss.com/ui stabilizes.

---

## Does Official shadcn Blocks Make These Unnecessary?

**No.** Official shadcn blocks cover approximately 20-30 reference implementations in 4 categories (dashboards, sidebars, auth, basic sections). They are starting points, not comprehensive:

| Need                                          | Official Blocks | Third-party                        |
| --------------------------------------------- | --------------- | ---------------------------------- |
| Dashboard layouts                             | Yes (2-3)       | ReUI (many more patterns)          |
| Marketing pages (hero, pricing, features)     | No              | shadcnblocks, Aceternity, Magic UI |
| Animated effects                              | No              | Magic UI, Aceternity, Cult UI      |
| Complex app UI (data grids, kanban, sortable) | No              | ReUI                               |
| Authentication pages                          | Yes (basic)     | shadcnblocks (more variations)     |

## Proposed Component Search Order (Updated)

```
1. shadcn/ui (official registry, 440+ components)
2. Supabase UI (auth forms, realtime chat, file dropzone, avatar stack)
3. Vercel AI Elements (29 AI-ready components)
4. Vercel AI SDK hooks (useChat, useCompletion, useObject)
5. ReUI (app UI patterns: data grids, kanban, complex forms) — NEW
6. Magic UI (animated effects for marketing) — NEW, use selectively
7. shadcnblocks (page blocks for marketing-heavy forks) — NEW, paid
8. Pro libraries (evaluate per-project)
9. Custom (last resort, ask before building)
```

**Decision needed:** Should tiers 5-7 be part of the boilerplate's default search order, or only recommended for specific fork types?
