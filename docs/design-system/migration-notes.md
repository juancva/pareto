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

> Last updated: 2026-03-25
> Status: Research complete. No migrations executed yet. Decisions pending.

## Migration Opportunities

### 1. Style Field: `"new-york"` to `"radix-vega"`

| Current | New |
|---------|-----|
| `"style": "new-york"` | `"style": "radix-vega"` |

**Impact:** Purely a naming change in `components.json`. Vega is the direct successor of the classic "new-york" look. Existing components continue to work.

**Risk:** Low. Backward-compatible.

**Decision needed:** Should we adopt `radix-vega`, or choose a different preset (Nova for dashboards, Maia for consumer apps)? This is a **boilerplate decision**: whichever preset we choose becomes the default for all forks. Forks can override, but switching presets requires reinstalling all components.

**Recommendation:** Stay with Vega (general-purpose). Forks choose their own preset. Document the choice in the fork onboarding guide.

### 2. Color Format: HSL to OKLCH

| Current | New |
|---------|-----|
| `--primary: 0 0% 9%` | `--primary: oklch(0.205 0 0)` |
| `hsl(var(--primary))` in `@theme` | `var(--primary)` directly (OKLCH stored as full value) |

**Impact:** Changes all token values in `globals.css` and the `@theme {}` block. Component code is unaffected (uses `bg-primary`, not `bg-[hsl(...)]`).

**Risk:** Medium. Purely cosmetic for neutral palette (achromatic colors look identical in HSL and OKLCH). But affects how brand colors are specified in forks.

**Decision needed:** Migrate now (cleaner for new forks) or defer (no visible difference with neutral palette)?

**Recommendation:** Migrate when we do the next design system task. It is a non-breaking change that aligns us with the current standard.

### 3. Radius Scale: Subtraction to Proportional

| Current | New |
|---------|-----|
| `calc(var(--radius) - 2px)` | `calc(var(--radius) * 0.8)` |
| 3 sizes (sm, md, lg) | 7 sizes (sm, md, lg, xl, 2xl, 3xl, 4xl) |

**Impact:** Changes the `@theme {}` block. Components using `rounded-md`, `rounded-lg` get slightly different values. The proportional system scales better when `--radius` is changed.

**Risk:** Low-medium. Some visual differences at non-default radius values.

### 4. Unified Radix Package

| Current | New |
|---------|-----|
| `@radix-ui/react-checkbox`, `@radix-ui/react-dialog`, etc. | Single `radix-ui` package |

**Migration:** `pnpm dlx shadcn@latest migrate radix`

**Impact:** Cleaner `package.json`. Fewer dependencies to manage.

**Risk:** Low. The CLI handles the migration automatically.

### 5. Sidebar Tokens

Not currently defined. Needed when implementing the admin portal (Phase 1D).

New tokens: `--sidebar-background`, `--sidebar-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border`, `--sidebar-ring`.

### 6. Separate Heading/Body Fonts

Current: single Geist Sans for everything. New system supports separate heading and body font configuration.

**Decision needed:** Evaluate during Phase 2C (onboarding wizard brand setup).

## New Components to Evaluate

Components in the current shadcn/ui registry that Blueprint has not installed:

| Component | Potential use in Blueprint |
|-----------|--------------------------|
| Breadcrumb | Admin portal navigation (Phase 1D) |
| Button Group | Form actions, toolbar grouping |
| Carousel | Onboarding wizard (Phase 2C), image galleries |
| Chart | Admin analytics dashboard (Phase 1D) |
| Collapsible | Settings panels, FAQ sections |
| Combobox | Searchable selects (user/role assignment) |
| Context Menu | Right-click actions in admin |
| Data Table | Admin user management, any list view |
| Drawer | Mobile navigation, bottom sheets |
| Hover Card | User profile previews |
| Menubar | Admin toolbar |
| Navigation Menu | Main navigation |
| Progress | File upload progress, onboarding progress |
| Radio Group | Settings forms |
| Resizable | Dashboard panels |
| Sidebar | Admin layout (Phase 1D) |
| Slider | Range inputs |
| Toggle / Toggle Group | View mode switches |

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

**Decision needed:** Add to Blueprint's `.mcp.json`? Would complement (or replace?) our `/find-ui-components` skill and `ui-component-researcher` agent.

**Recommendation:** Add it. It provides real-time registry search that our skills cannot match (they rely on static knowledge). Keep `/find-ui-components` for the multi-registry orchestration (Supabase UI, Vercel AI Elements, third-party) that the shadcn MCP does not cover.

## Downstream Updates Needed

Files, skills, agents, and rules that reference shadcn/ui and may need updates when migrations are executed:

### Project-level (Blueprint)

| File | What to update |
|------|---------------|
| `components.json` | `style` field format, potentially `baseColor` |
| `app/globals.css` | Token format (HSL to OKLCH), radius scale, sidebar tokens |
| `CLAUDE.md` Design System section | Style naming, mention presets, OKLCH |
| `docs/product/app-snapshot.md` | Design System section (link to this folder) |
| `.mcp.json` | Add shadcn MCP server |

### User-level (cross-project)

| File | What to update |
|------|---------------|
| `~/.claude/docs/design-system-ecosystem.md` | Full rewrite with new ecosystem info |
| `~/.claude/projects/.../memory/design-system-decisions.md` | Update with new style system |
| `~/.claude/projects/.../memory/platform-first-components.md` | Add third-party registries to search order |

### Skills

| Skill | What to update |
|-------|---------------|
| `/find-ui-components` | Add third-party registries, mention shadcn MCP |
| `/design-first-ui` | Reference new preset system |
| `/ui-component-researcher` | Search across new registries |

### Agents

| Agent | What to update |
|-------|---------------|
| `ui-builder` | New preset awareness, OKLCH tokens |
| `ui-component-researcher` | Registry search expansion |
| `design-reviewer` | New token format, preset compliance |
| `frontend-reviewer` | OKLCH awareness |

### Rules

| Rule | What to update |
|------|---------------|
| `design-system-enforcement.md` | OKLCH format, new tokens |
| `design-first-workflow.md` | Mention shadcn/create, presets |

### Standards

| Standard | What to update |
|----------|---------------|
| `frontend/*` in agent-os | Token format, component search order |
