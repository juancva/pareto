# Modular Layout

Structural layout patterns for composing pages and sections. Covers breakpoints, container roles, responsive grids, and positioning conventions.

Complements `spacing-scale` (spacing values), `content-area-layout` (component-level composition), and `responsive-design-patterns` (overflow fixes).

## Breakpoint Reference

Tailwind defaults. Mobile-first: write base styles for smallest viewport, layer up.

| Breakpoint | px   | Typical use                                                  | Notes                               |
| ---------- | ---- | ------------------------------------------------------------ | ----------------------------------- |
| (base)     | 0    | Single column, stacked layouts                               | Default for all styles              |
| `sm`       | 640  | Compact two-column (label + input), horizontal toolbars      | Rarely used for layout; prefer `md` |
| `md`       | 768  | Two-column layouts, table visibility, sidebar collapse point | Primary layout breakpoint           |
| `lg`       | 1024 | Three-column grids, persistent sidebar, expanded toolbars    | Secondary layout breakpoint         |
| `xl`       | 1280 | Wide content areas, four-column grids                        | Used sparingly                      |
| `2xl`      | 1536 | Max-width constraint for ultra-wide monitors                 | Mostly for `max-w-*` caps           |

**Rules:**

- Start at `md` for layout shifts (not `sm`). `sm` is for minor adjustments (stacking to inline).
- Never skip breakpoints in grid progressions: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3` (not `grid-cols-1 lg:grid-cols-3`).
- Sidebar-aware layouts: the app sidebar consumes ~256px, so `md` effectively behaves like mobile when sidebar is open. Use `lg` as the primary layout breakpoint for sidebar-present pages. See `admin-ui-patterns` for filter bar breakpoints.

## Container Roles (Div Wrapper Taxonomy)

Every structural div serves one of three roles. Mixing roles in a single div creates coupling.

### 1. Constraint wrapper

Sets max-width and centers content. Never sets flex/grid or gap.

```tsx
// Page-level constraint (use PageShell instead of raw div)
<div className="mx-auto max-w-5xl">{children}</div>
```

| Context                   | Max-width                 | Example                      |
| ------------------------- | ------------------------- | ---------------------------- |
| Full page (data-heavy)    | `max-w-7xl`               | Admin tables, dashboards     |
| Full page (form/settings) | `max-w-2xl`               | Account settings, onboarding |
| Full page (mixed)         | `max-w-5xl`               | Default via `PageShell`      |
| Prose content             | `max-w-prose` (65ch)      | Help articles, changelogs    |
| Dialog/Sheet body         | None (overlay handles it) | Inherited from overlay width |

**Use scale values** (`max-w-sm`, `max-w-md`, `max-w-lg`, `max-w-xl`, `max-w-2xl`... `max-w-7xl`). Never arbitrary (`max-w-[500px]`) unless documented with `{/* ds-exception: reason */}`.

### 2. Flow wrapper

Sets direction and gap. Never sets width constraints or margins.

```tsx
// Vertical flow (most common)
<div className="flex flex-col gap-6">
  {children}
</div>

// Horizontal flow with wrap
<div className="flex flex-wrap items-center gap-3">
  {children}
</div>
```

**Rules:**

- `gap` over `space-y` for composition wrappers (gap works with both flex and grid; space-y breaks with conditional rendering).
- Reusable components never set `mt-*`/`mb-*`/`pt-*`/`pb-*` on their root (margin-free principle). Parent flow wrapper controls spacing via `gap-*`.

### 3. Bleed wrapper

Allows full-width backgrounds while constraining inner content.

```tsx
// Full-width background with constrained content
<section className="bg-muted">
  <div className="mx-auto max-w-5xl px-4 py-8">{children}</div>
</section>
```

The outer div owns the background color. The inner div is a constraint wrapper.

## min-w-0 as Composition Principle

Flex children default to `min-width: auto`, meaning they refuse to shrink below their content width. This causes column expansion and horizontal overflow.

**When to apply `min-w-0`:**

| Situation                                         | Fix                                          |
| ------------------------------------------------- | -------------------------------------------- |
| Flex child contains truncatable text (`truncate`) | `min-w-0` on the flex child                  |
| Table cell with flex layout and text              | `min-w-0` + `truncate` on the text container |
| Sidebar + main layout                             | `min-w-0` on the main content area           |
| Any flex child that might contain long strings    | `min-w-0` on that child                      |

```tsx
// WRONG: name column will expand instead of truncating
<div className="flex items-center gap-3">
  <span className="truncate">{longName}</span>
</div>

// CORRECT
<div className="flex min-w-0 items-center gap-3">
  <span className="truncate">{longName}</span>
</div>
```

## Responsive Grid Patterns

Use CSS Grid for equal-width card/stat layouts. Use Flexbox for variable-width content.

```tsx
// Stat cards: 1 → 2 → 4
<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
  <StatCard />
</div>

// Content cards: 1 → 2 → 3
<div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
  <ContentCard />
</div>

// Two-column form: 1 → 2
<div className="grid grid-cols-1 gap-6 md:grid-cols-2">
  <FormField />
</div>
```

**Rules:**

- Grid for equal-width items. Flexbox (`flex flex-wrap`) for variable-width items.
- Always start with `grid-cols-1` (mobile). Never assume multi-column base.
- Use `gap-4` for dense layouts (stats, compact cards). Use `gap-6` for content cards, form sections.
- Don't mix `grid-cols-*` with `col-span-*` unless you need asymmetric layouts (sidebar + main). Prefer separate grid containers over complex span logic.

## Position Conventions

### `sticky`

| Use case      | Pattern                                                             | Notes                                                                                |
| ------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Page header   | `sticky top-0 z-10 bg-background`                                   | Needs explicit `bg-*` or content shows through                                       |
| Filter bar    | `sticky top-0 z-10 border-b border-border/40 bg-background pb-4`    | Data tables: keep search + filters visible while table scrolls. `top-0` is relative to `<main id="main-content">`, not the viewport (see `sidebar-scroll-containment`). Page title + description scroll away; breadcrumb in `SiteHeader` provides wayfinding. |
| Tab bar       | `sticky top-0 z-10 border-b border-border/40 bg-background pb-4`    | Tabbed settings (account, admin settings): keep tab navigation visible while content scrolls. Same mechanics as filter bar. |
| Table header  | `sticky top-0 z-10`                                                 | Applied to `<thead>` or header row                                                   |
| Sidebar       | `sticky top-16 h-[calc(100vh-4rem)]`                                | Below page header (top = header height)                                              |

**Sticky Toolbar Pattern (filter bar / tab bar):**

The `border-b border-border/40` provides visual feedback when content scrolls behind the sticky element (always visible at 40% opacity; no JS). The `pb-4` extends the sticky surface to absorb the gap that was previously provided by the parent flex `gap-*`. When splitting a toolbar out of a shared flex container, wrap the remaining content (table + pagination, or tab content) in its own `flex min-w-0 flex-col gap-4` wrapper to preserve spacing.

Why page title + description are NOT sticky: the breadcrumb in `SiteHeader` already provides persistent wayfinding; sticking title + description + separator would waste ~160px of vertical space. Industry convention (Supabase, Vercel, Linear): title scrolls away, toolbar/tabs stick.

### `fixed`

Reserved for app-level elements that persist across route changes:

- App sidebar shell
- Global toast container
- Mobile bottom nav
- Cookie consent banners

Components should almost never use `fixed`. If tempted, check if `sticky` works first.

### `absolute`

| Safe use                   | Pattern                                              |
| -------------------------- | ---------------------------------------------------- |
| Badge/indicator on icon    | `relative` parent + `absolute -top-1 -right-1`       |
| Overlay positioned content | Inside a `relative` container with `overflow-hidden` |
| Password toggle in input   | `absolute right-3 top-1/2 -translate-y-1/2`          |

**Gotcha:** `absolute` inside `overflow-hidden` clips the element. If the element must escape the container, move it outside or remove `overflow-hidden`. Document with `{/* ds-exception: reason */}`.

### `relative`

Required on any parent that needs to anchor `absolute` children. Do not add `relative` speculatively; only when a child needs it.

## Page Shell Hierarchy

The full div nesting from root to content:

```
<body>
  └── App shell (sidebar + main wrapper)
      ├── Sidebar (fixed/sticky, 256px)
      └── Main area (flex-1 min-w-0)
          └── PageShell (constraint + padding)
              ├── Page header (title, description, breadcrumbs)
              └── Page content (flow wrapper)
                  ├── Toolbar (filters, search, actions)
                  └── Content area (table, cards, form)
```

**Rules:**

- Main area always gets `min-w-0` (prevents sidebar from being pushed off-screen by wide content).
- `PageShell` owns page padding (`px-4 py-6 lg:px-6 lg:py-8`) and max-width. Children never add their own page-level padding.
- Scrolling happens on the main area, not on individual content sections (unless the content section has its own scroll context, like a code editor).

## Anti-patterns

| Anti-pattern                                                     | Fix                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| Nesting constraint inside constraint (`max-w-5xl` > `max-w-3xl`) | One constraint per content region                                   |
| Flow wrapper with margin (`flex flex-col gap-6 mt-8`)            | Separate flow from spacing: parent sets margin, child sets flex+gap |
| Arbitrary breakpoint (`min-[932px]:grid-cols-3`)                 | Use standard breakpoints (`lg:grid-cols-3`)                         |
| `w-screen` or `100vw`                                            | Use `w-full` on constrained ancestor                                |
| `position: fixed` on a component                                 | `sticky` or lift to app shell level                                 |

## See Also

- `spacing-scale` for spacing values and named tokens
- `content-area-layout` for component-level composition (tabs, forms, cards, overlays)
- `responsive-design-patterns` for overflow prevention and table-to-card patterns
- `component-patterns` for margin-free principle and split criteria
- `admin-ui-patterns` for sidebar-aware filter breakpoints
