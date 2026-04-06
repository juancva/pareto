# Design-First Workflow

All new UI (pages, significant components, layouts) goes through a 4-step design-first workflow before implementation. Backend RPCs can be built in parallel.

```
// BAD
// Task: "Build admin user table"
// Developer jumps straight to coding <DataTable> with real RPC calls
// Stakeholder sees it, wants different columns and layout
// Rework: rebuild component from scratch

// GOOD
// Task: "Build admin user table"
// Step 1: /find-ui-components finds shadcn DataTable block
// Step 2: Box-drawing mockup with columns, actions, filters
// Step 3: Human approves mockup
// Step 4: Implement with approved components + wire to get_admin_users() RPC
```

## Workflow

### Step 1: Component Research

Run `/find-ui-components` with the UI need description. The skill handles the full tiered search automatically. Priority order for reference:

**Tier 1 (always):** shadcn/ui blocks + primitives → Supabase UI → shadcnblocks (1429 blocks, Pro license active)
**Tier 2 (when category matches):** Vercel AI Elements (AI) → Tremor (charts) → Magic UI (animations) → Aceternity UI (animations)
**Tier 3 (ask user first):** Tailwind UI (paid) → 21st.dev (last resort)
**Excluded:** COSS UI (Base UI primitives, incompatible), Origin UI (legacy/unmaintained), Preline UI (incompatible architecture), Radix Themes (own design system conflicts with shadcn/ui CSS vars approach)

For page-level composition (landing page, dashboard, settings), pass `--page <type>` to get a per-section block recommendation table.

### Step 2: Mockup

Present a box-drawing layout showing:

- Component arrangement and hierarchy
- Component sources (which registry each comes from)
- Design token choices (semantic colors, spacing scale values)
- States covered (loading, error, empty, success)

### Step 3: Human Approval

Wait for explicit sign-off. If rejected, iterate on mockup. Never implement before approval.

### Step 4: Implementation

Build using approved components via `/design-first-ui` skill. Semantic tokens only, dark mode verified, a11y baseline met.

## What "UI Approved" Means

A component is approved when:

- It runs in the browser with mock/stub data (not necessarily real RPCs)
- The human has seen it and explicitly approved the visual design
- Component sources are declared (no surprise custom components)

## Exceptions

Backend infrastructure (auth schema, migrations, RLS, RPCs) can run in parallel with Steps 1-3. They don't depend on UI shape. Only Step 4 (wiring UI to RPCs) requires both to be ready.

Skip the full workflow for: trivial tweaks (< 3 elements), bug fixes, text-only changes, backend work, existing prop changes.

## Integration with Planning

- `/shape-spec`: add `design_research_required: true` to task YAML for UI tasks
- `planner`: split UI tasks into research, mockup, and implementation sub-tasks
- `/product-discovery`: ask about design approach preferences in gap analysis
- `/execute-plan`: UI tasks with `design_research_required` dispatch to `ui-builder` agent

## Rules

- **Research before building**: always check platform registries before custom components
- **Mockup before code**: visual approval prevents rework
- **Standard defines WHAT/WHY**: this file is the authoritative workflow definition
- **Rule defines WHEN**: `~/.claude/rules/design-first-workflow.md` triggers on UI tasks
- **Skill defines HOW**: `/design-first-ui` implements the execution steps
- See also: ADR-0026, `frontend/platform-first-ui`, `frontend/tailwind-design-tokens`
