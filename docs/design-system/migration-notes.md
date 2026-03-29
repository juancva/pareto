---
TITLE: Design System Migration Notes
AI_CONTEXT: Load when planning design system upgrades, evaluating shadcn/ui changes, or deciding what to update in Blueprint's UI foundation.
DEPENDENCIES:
  - ./README.md
  - ./tokens-and-theming.md
  - ./shadcn-ecosystem.md
TECH: [frontend]
---

# Design System Migration Notes

> Last updated: 2026-03-29
> Status: Migration to radix-vega/OKLCH complete (ADR-0037). See completed items below.

## Completed Migrations

### 1. Style Field: `"new-york"` to `"radix-vega"` (2026-03-29)

`components.json` `style` field updated. Vega is the direct successor of the classic "new-york" look. All 28 components regenerated. See ADR-0037.

### 2. Color Format: HSL to OKLCH (2026-03-29)

`globals.css` migrated from bare HSL values to `oklch()` format. `@theme {}` changed to `@theme inline {}` (required for correct dark mode variable tracking). Base color: stone. Custom tokens `--success` and `--warning` (ADR-0030) preserved and converted. Component code is unaffected (uses semantic tokens like `bg-primary`).

### 3. Unified Radix Package (2026-03-29)

Individual `@radix-ui/react-*` packages removed. Now uses single `radix-ui` monorepo package.

### 4. Font Variable Rename (2026-03-29)

`--font-geist-sans` renamed to `--font-sans` to follow the new font registry conventions.

### 5. New Component: `input-group` (2026-03-29)

Added as part of the radix-vega regeneration. Total: 28 components.

### 6. New Dependency: `tw-animate-css` (2026-03-29)

Added as a peer dependency for animation utilities in the new preset system.

## Pending Migrations

### Radius Scale: Subtraction to Proportional

| Current                     | New                                     |
| --------------------------- | --------------------------------------- |
| `calc(var(--radius) - 2px)` | `calc(var(--radius) * 0.8)`             |
| 3 sizes (sm, md, lg)        | 7 sizes (sm, md, lg, xl, 2xl, 3xl, 4xl) |

Deferred. The proportional system is available in the `@theme inline {}` block but not yet adopted. Low urgency for neutral palette.

### Sidebar Tokens

Not currently defined. Needed when implementing the admin portal (Phase 1D).

New tokens: `--sidebar-background`, `--sidebar-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border`, `--sidebar-ring`.

### Separate Heading/Body Fonts

Current: single Geist Sans for everything. New system supports separate heading and body font configuration.

**Decision needed:** Evaluate during Phase 2C (onboarding wizard brand setup).

## New Components to Evaluate

Components in the current shadcn/ui registry that Blueprint has not installed:

| Component             | Potential use in Blueprint                    |
| --------------------- | --------------------------------------------- |
| Breadcrumb            | Admin portal navigation (Phase 1D)            |
| Button Group          | Form actions, toolbar grouping                |
| Carousel              | Onboarding wizard (Phase 2C), image galleries |
| Chart                 | Admin analytics dashboard (Phase 1D)          |
| Collapsible           | Settings panels, FAQ sections                 |
| Combobox              | Searchable selects (user/role assignment)     |
| Context Menu          | Right-click actions in admin                  |
| Data Table            | Admin user management, any list view          |
| Drawer                | Mobile navigation, bottom sheets              |
| Hover Card            | User profile previews                         |
| Menubar               | Admin toolbar                                 |
| Navigation Menu       | Main navigation                               |
| Progress              | File upload progress, onboarding progress     |
| Radio Group           | Settings forms                                |
| Resizable             | Dashboard panels                              |
| Sidebar               | Admin layout (Phase 1D)                       |
| Slider                | Range inputs                                  |
| Toggle / Toggle Group | View mode switches                            |

## shadcn MCP Server

**What:** An MCP server that exposes component browsing, search, and installation as tools.

**Configuration:**

```json
{
  "mcpServers": {
    "shadcn": {
      "command": "npx",
      "args": ["shadcn@latest", "mcp"]
    }
  }
}
```

**Decision: Adopted (2026-03-27).** Added to Blueprint's `.mcp.json`. Provides real-time registry search. `/find-ui-components` retained for multi-registry orchestration (Supabase UI, Vercel AI Elements, third-party) and mockup generation that the MCP does not cover.

## Downstream Updates Reference

Files, skills, agents, and rules that reference shadcn/ui. Project-level updates were applied as part of the radix-vega migration (2026-03-29). User-level and skills/agents updates are pending.

### Project-level (Blueprint)

| File                              | Status                                      |
| --------------------------------- | ------------------------------------------- |
| `components.json`                 | Done (style: radix-vega, baseColor: stone)  |
| `app/globals.css`                 | Done (OKLCH, @theme inline {})              |
| `CLAUDE.md` Design System section | Done                                        |
| `docs/product/app-snapshot.md`    | Done                                        |
| `CLAUDE.md` Design System section | Style naming, mention presets, OKLCH        |
| `docs/product/app-snapshot.md`    | Design System section (link to this folder) |
| `.mcp.json`                       | Add shadcn MCP server                       |

### User-level (cross-project)

| File                                                         | What to update                             |
| ------------------------------------------------------------ | ------------------------------------------ |
| `~/.claude/docs/design-system-ecosystem.md`                  | Full rewrite with new ecosystem info       |
| `~/.claude/projects/.../memory/design-system-decisions.md`   | Update with new style system               |
| `~/.claude/projects/.../memory/platform-first-components.md` | Add third-party registries to search order |

### Skills

| Skill                      | What to update                                 |
| -------------------------- | ---------------------------------------------- |
| `/find-ui-components`      | Add third-party registries, mention shadcn MCP |
| `/design-first-ui`         | Reference new preset system                    |
| `/ui-component-researcher` | Search across new registries                   |

### Agents

| Agent                     | What to update                      |
| ------------------------- | ----------------------------------- |
| `ui-builder`              | New preset awareness, OKLCH tokens  |
| `ui-component-researcher` | Registry search expansion           |
| `design-reviewer`         | New token format, preset compliance |
| `frontend-reviewer`       | OKLCH awareness                     |

### Rules

| Rule                           | What to update                 |
| ------------------------------ | ------------------------------ |
| `design-system-enforcement.md` | OKLCH format, new tokens       |
| `design-first-workflow.md`     | Mention shadcn/create, presets |

### Standards

| Standard                 | What to update                       |
| ------------------------ | ------------------------------------ |
| `frontend/*` in agent-os | Token format, component search order |
