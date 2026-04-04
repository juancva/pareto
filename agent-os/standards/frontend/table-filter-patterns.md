# Table Filter Patterns

Decision framework for data table filter layout, search scope, and component selection.

## Search Input: Always Present

Search is **mandatory on ALL data tables** (offset and cursor). The only exception is pure notification/activity feeds where text search adds no value (social timelines, notification lists).

Audit logs, admin tables, order histories, and transaction lists are **investigation tools**, not passive feeds. They always need search.

### UUID in Search

**Default: always include `id::text ILIKE` in the search fan-out.** Every data table's search RPC should accept UUID (full or partial) alongside human-readable fields. This is the default because support staff, admins, and developers frequently look up records by ID from logs, tickets, or other systems.

**Opt-out only** when the table is purely consumer-facing and users never interact with IDs (e.g., a public product catalog with no visible IDs). This is rare in SaaS, admin, and internal tool apps.

| Table context              | UUID searchable | Notes                                          |
| -------------------------- | --------------- | ---------------------------------------------- |
| Admin tables (users, logs) | Yes (default)   | Support tickets, forensic investigation        |
| Orders, transactions       | Yes (default)   | Payment debugging, Stripe refs                 |
| Products, posts, contacts  | Yes (default)   | Support staff may paste IDs from other systems |
| Settings, config           | Opt-out OK      | No user-visible UUIDs, low record count        |
| Public catalog (no IDs)    | Opt-out OK      | End users never see or interact with UUIDs     |

**Implementation:** `p.id::text ILIKE '%' || v_safe_search || '%'` in the RPC WHERE fan-out. No index needed (UUID cast to text is a sequential comparison on the PK, fast for small-to-medium tables; add `gin(id::text gin_trgm_ops)` only if profiling shows a bottleneck above ~50K rows).

### Search Placeholder

Always descriptive. Mention "ID" when the RPC accepts UUID search:

```
"Search by name, email, or ID..."      -- users
"Search by user, action, or ID..."     -- audit logs
"Search by order ID or customer..."    -- orders
```

## Filter Layout Decision Tree

```
How many filter dimensions (excluding search)?
│
├── 1-3 filters
│   └── INLINE: render directly in toolbar as Select/Popover
│
├── 4-6 filters
│   └── HYBRID: 2-3 most-used inline + "Filters (N)" button → Sheet
│
└── 7+ filters
    └── FULL SHEET: all filters in a right Sheet with Apply button
        Group into accordion sections after 5 groups
```

### Sidebar-aware breakpoints (CRITICAL)

In sidebar layouts, the CSS viewport breakpoint does NOT equal the content area width. At 768px viewport with a ~340px sidebar, the content area is only ~428px.

**Rule:** Filter toolbar inline layout (`flex-row`) must use `lg:` (1024px), not `sm:` (640px). At `lg`, the content area is ~684px (1024 - 340), which is wide enough for search + 2-3 inline selects.

| Viewport          | Sidebar          | Content area | Filter layout          |
| ----------------- | ---------------- | ------------ | ---------------------- |
| < 768px (mobile)  | Hidden           | 100%         | Stacked (`flex-col`)   |
| 768px (tablet)    | Visible (~340px) | ~428px       | Stacked (`flex-col`)   |
| 1024px+ (desktop) | Visible (~340px) | ~684px+      | Inline (`lg:flex-row`) |

**Applies to:** search `className` (`lg:flex-1`), select triggers (`lg:w-44`), date pickers (`lg:w-60`), filter container grid (`lg:flex lg:w-auto`).

### Mobile and tablet (< lg, 1024px)

Regardless of filter count:

- Search input stays full-width
- ALL other filters stack below search, full-width or `grid grid-cols-2 gap-2` for compact groups
- For 4+ filters: collapse behind a "Filters (N)" button opening a Sheet
- Inside the Sheet: use `grid grid-cols-2 gap-3` for compact layout

### Desktop (>= lg)

Follow the decision tree above. Toolbar uses `flex flex-wrap items-start gap-3`. Use `items-start` so inputs with auxiliary text (hints, errors) grow downward without misaligning sibling controls.

## Filter Component Selection

| Filter type                  | Component                            | Notes                                                             |
| ---------------------------- | ------------------------------------ | ----------------------------------------------------------------- |
| Enum, single-select          | `Select` (shadcn/ui)                 | Action type, status, role                                         |
| Enum, multi-select (faceted) | `Popover` + `Command` + checkboxes   | Tasks example pattern. For advanced: bazza/ui `data-table-filter` |
| Date range                   | `Popover` + `Calendar mode="range"`  | Extract reusable `DateRangeFilter` when used in 2+ tables         |
| Number range                 | `Popover` + two `Input[type=number]` | Price range, amount range                                         |
| Boolean toggle               | `Toggle` or `Switch`                 | Active/inactive, archived                                         |

### Active Filter Count Badge

When using the Hybrid or Full Sheet pattern, the trigger button shows an active filter count:

- Count = number of **active filter dimensions**, not total selected values (if Status has 3 values and Priority has 1, badge shows `2`)
- Badge uses `bg-primary text-primary-foreground` (not muted)
- No badge when count is 0
- Format: `Filters (3)` or icon `<Filter className="size-4" />` + Badge

## Clear Filters

- Label: **"Clear filters"** (text, ghost variant). Consistent across all tables.
- Appears when `hasActiveFilters` is true
- Resets all filters AND search to default values
- Position: after the last filter in the toolbar, or right-aligned

## Toolbar Order

```
[SearchInput] [Filter A] [Filter B] [... | Filters (N)] [Clear filters] ── [Column visibility] [Export]
```

1. Search input first (highest frequency action)
2. Inline filters second
3. "Filters" button (if hybrid/sheet pattern)
4. Clear filters (visible only when active)
5. Right-aligned: column visibility, export, bulk actions

## shadcn Ecosystem References

| Component                      | Source           | Use case                                                    | Install                                                     |
| ------------------------------ | ---------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| Tasks example (faceted filter) | shadcn/ui source | Copy-paste `DataTableFacetedFilter` for simple multi-select | Manual copy from GitHub                                     |
| `data-table-filter`            | bazza/ui         | Linear-style advanced filters (text, number, date, option)  | `pnpm dlx shadcn@latest add https://ui.bazza.dev/r/filters` |
| `tablecn`                      | sadmann7         | Full table template reference                               | Clone from github.com/sadmann7/shadcn-table                 |

**Decision:** for simple 1-3 enum filters, use the inline Select pattern already in Blueprint. For advanced multi-select/faceted needs, evaluate bazza/ui before building custom.

## See also

- `frontend/data-table-interactivity` -- search requirements, sort, empty states
- `frontend/admin-ui-patterns` -- toolbar layout, pagination components
- `frontend/url-state-management` -- nuqs patterns, kebab-case params
- `frontend/content-area-layout` -- toolbar spacing tokens
