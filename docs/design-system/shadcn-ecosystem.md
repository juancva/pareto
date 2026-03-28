---
TITLE: shadcn/ui Ecosystem
AI_CONTEXT: Load when searching for components, understanding the shadcn/ui toolchain, or evaluating what is available before building custom UI.
DEPENDENCIES:
  - ./README.md
  - ./third-party-registries.md
TECH: [frontend]
---

# shadcn/ui Ecosystem

> Last updated: 2026-03-25

## Architecture

```
┌─────────────────────────────────────────────────┐
│                 shadcn/create                    │
│  Visual builder at ui.shadcn.com/create          │
│  Generates: preset + tokens + setup command      │
├─────────────────────────────────────────────────┤
│              PRESETS (5 styles)                   │
│  Vega · Nova · Maia · Lyra · Mira                │
│  Each rewrites component code, not just colors   │
├─────────────────────────────────────────────────┤
│                  BLOCKS                          │
│  Composed page sections (dashboard, sidebar,     │
│  auth, marketing). ~20-30 official blocks.       │
├─────────────────────────────────────────────────┤
│               COMPONENTS                         │
│  Primitives: button, input, dialog, table, etc.  │
│  440+ in official registry.                      │
├─────────────────────────────────────────────────┤
│            PRIMITIVE LAYER                        │
│  Radix UI (default) or Base UI (alternative)     │
│  Unified `radix-ui` package (no more individual  │
│  @radix-ui/react-* packages)                     │
├─────────────────────────────────────────────────┤
│           THEME / TOKENS                         │
│  CSS variables in globals.css                    │
│  OKLCH format (new) or HSL (legacy)              │
│  Tailwind v4 @theme {} integration               │
└─────────────────────────────────────────────────┘
```

## Presets

Introduced December 2025 with CLI v4. Presets go beyond colors: they **rewrite component code** (padding, spacing, border-radius, font-weight, structure).

| Preset | Character | Best for |
|--------|-----------|----------|
| **Vega** | Classic shadcn/ui look, medium radius, balanced spacing | General-purpose apps. Direct successor to old "new-york" style |
| **Nova** | Reduced padding/margins, compact | Dashboards, admin panels, data-heavy apps |
| **Maia** | Soft, fully-rounded, generous spacing | Consumer products, landing pages, friendly UX |
| **Lyra** | Zero border radius, boxy, sharp, mono font pairing | Developer tools, technical interfaces, terminals |
| **Mira** | Most compact, densest | Spreadsheet-style tables, complex dashboards, trading UIs |

**Style field format:** `{library}-{preset}`. Ten valid combinations:
- `radix-vega`, `radix-nova`, `radix-maia`, `radix-lyra`, `radix-mira`
- `base-vega`, `base-nova`, `base-maia`, `base-lyra`, `base-mira`

**Choosing a preset:** This is a code-generation decision, not a runtime toggle. Once chosen, all components installed via `shadcn add` are generated with that preset's code. Changing preset mid-project requires reinstalling all components.

## shadcn/create

Visual builder at [ui.shadcn.com/create](https://ui.shadcn.com/create). Now the **recommended** way to start a new shadcn/ui project.

**What you can configure:**
- Style (Vega/Nova/Maia/Lyra/Mira)
- Base Color (Neutral, Stone, Zinc, Mauve, Olive, Mist, Taupe)
- Theme
- Chart Color
- Heading font (separate from body font)
- Body font
- Icon Library (Lucide, etc.)
- Radius
- Menu style (Default/Solid)
- Menu Accent (Subtle, etc.)

**Output:** A framework-specific setup command. Supports Next.js, Vite, Laravel, React Router, Astro, and TanStack Start.

## CLI v4

### Key Commands

| Command | Purpose |
|---------|---------|
| `shadcn init` | Initialize project (alias: `shadcn create`) |
| `shadcn add [components...]` | Install components from any registry |
| `shadcn view [component]` | Preview component code before installing |
| `shadcn search @registry -q "query"` | Search across registries |
| `shadcn docs [component]` | Fetch component docs from CLI |
| `shadcn info` | Show project config, installed components |
| `shadcn build` | Build a custom registry for publishing |
| `shadcn migrate radix` | Migrate to unified `radix-ui` package |
| `shadcn migrate rtl` | Convert physical CSS to logical (LTR/RTL) |
| `shadcn migrate icons` | Switch icon library |

### Init Flags

| Flag | Purpose |
|------|---------|
| `-t, --template` | Framework: `next`, `vite`, `start`, `react-router`, `astro` |
| `-b, --base` | Primitive library: `radix` or `base` |
| `-p, --preset` | Preset: `vega`, `nova`, `maia`, `lyra`, `mira` |
| `--rtl` | Enable RTL support |
| `-d, --defaults` | Skip all prompts |
| `-f, --force` | Overwrite existing config |

## Registry System

The registry is a **code distribution system** for components, hooks, pages, configs, CSS, and rules. Not just UI components.

**Official registries:**
- `@shadcn` (440+ components)
- `@blocks` (official blocks)

**Third-party registries (installed via `shadcn add @namespace/component`):**
- `@reui` (1,000+ patterns)
- `@animate-ui` (200+ animated components)
- `@cult-ui` (67+ components)
- `@diceui` (100+ components)
- And 25+ more

See [third-party-registries.md](./third-party-registries.md) for evaluation.

**Configuring registries in `components.json`:**

```json
{
  "registries": {
    "@v0": "https://v0.dev/chat/b/{name}",
    "@acme": "https://registry.acme.com/{name}.json",
    "@private": {
      "url": "https://api.company.com/registry/{name}.json",
      "headers": {
        "Authorization": "Bearer ${REGISTRY_TOKEN}"
      }
    }
  }
}
```

## MCP Server

shadcn/ui now provides an MCP server for AI-assisted development.

**Configuration (`.mcp.json`):**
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

**Capabilities:**
1. Browse components across all configured registries
2. Search by name or natural language description
3. Install components via conversational prompts

Works with Claude Code, Cursor, VS Code, Codex. Supports private registries.

**Status:** Active in Blueprint (`.mcp.json`). Complements `/find-ui-components` for shadcn registry search. `/find-ui-components` still needed for Supabase UI, Vercel AI Elements, and mockup generation.

## Skills (shadcn-skills)

Third-party skills package (`mattbx/shadcn-skills`) referenced in CLI v4 release:

1. **shadcn-component-discovery**: Searches 1,500+ components across 30+ registries before building custom
2. **shadcn-component-review**: Validates components against shadcn patterns and all five presets

**Install:** `npx skills add mattbx/shadcn-skills`

**Blueprint consideration:** Overlaps with our `ui-component-researcher` agent and `/find-ui-components` skill. Evaluate whether to adopt, merge, or keep separate.

## Compatible Registries (Non-shadcn)

These are not shadcn registries but are compatible with the shadcn/ui ecosystem:

| Registry | Install method | Purpose |
|----------|---------------|---------|
| **Supabase UI** | `npx shadcn@latest add https://supabase.com/ui/r/{name}.json` | Auth forms, realtime chat, file dropzone, avatar stack, infinite query |
| **Vercel AI Elements** | `pnpm dlx ai-elements@latest` | 29 AI-ready components (chat bubbles, markdown renderer, code blocks) |

## Component Categories

Current official component count: 440+ across these categories:

**Layout:** Aspect Ratio, Collapsible, Resizable, Scroll Area, Separator, Sheet, Sidebar
**Navigation:** Breadcrumb, Command, Context Menu, Dropdown Menu, Menubar, Navigation Menu, Pagination, Tabs
**Data Display:** Avatar, Badge, Calendar, Card, Carousel, Chart, Data Table, Table
**Input:** Button, Button Group, Checkbox, Combobox, Date Picker, Form, Input, Input OTP, Label, Radio Group, Select, Slider, Switch, Textarea, Toggle, Toggle Group
**Feedback:** Alert, Alert Dialog, Dialog, Drawer, Hover Card, Popover, Progress, Skeleton, Sonner (toast), Tooltip
