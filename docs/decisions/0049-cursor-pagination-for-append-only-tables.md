---
ID: ADR-0049
TITLE: Cursor Pagination for Append-Only Tables
AI_CONTEXT: Load when implementing pagination on audit logs, event logs, activity feeds, or any append-only table
DEPENDENCIES:
  ["decisions/0023-datatable-in-boilerplate.md", "decisions/0042-nuqs-url-state-management.md"]
TECH: [nextjs, supabase]
---

# ADR-0049: Cursor Pagination for Append-Only Tables

## Status

Accepted (2026-03-30)

## Operational notes (Blueprint)

Footer copy, hidden rows-per-page, and fixed page size for admin tables are documented in **`docs/architecture/patterns/admin-table-pagination.md`** (search **`BLUEPRINT_PAGINATION_RANGE_COPY`**, **`BLUEPRINT_ADMIN_ROWS_PER_PAGE_UI`**).

## Context

The boilerplate includes two types of paginated admin tables:

1. **Users** (bounded, actively managed): tens to hundreds of rows
2. **Audit Logs** (unbounded, append-only): grows indefinitely

ADR-0023 established `DataTable` with `DataTablePagination` (offset-based) as the standard. However, offset pagination degrades on large append-only tables:

- `OFFSET 100000` requires scanning and discarding 100K rows (444x slower than cursor at scale)
- `COUNT(*)` on millions of rows is expensive and provides no functional value
- "Jump to page 47" has no meaningful use case on chronological event feeds
- New inserts shift page boundaries, causing rows to appear or disappear during navigation

## Decision

Use **two pagination components** based on the data characteristics:

| Component             | Strategy        | When to use                                                             |
| --------------------- | --------------- | ----------------------------------------------------------------------- |
| `DataTablePagination` | Offset          | Bounded tables with a known total (Users, Products, Settings)           |
| `CursorPagination`    | Cursor (keyset) | Append-only/unbounded tables (Audit Logs, Activity Feed, Notifications) |

### CursorPagination features

- Previous/Next navigation only (no page jumping)
- Same compact count style on the current page (`1 result` / `{n} results`; optional **Showing** prefix behind a flag)
- Opaque base64 cursor token encoding `(created_at, id)`
- `page_size + 1` fetch pattern to detect `has_more` without COUNT query
- Dedicated composite index: `(created_at DESC, id DESC)`

### DataTablePagination features

- Rows-per-page selector (10, 20, 30, 50) when **`SHOW_ADMIN_ROWS_PER_PAGE_SELECT`** is true; visible from `lg` when shown
- "Page X of Y" indicator **always** (including "Page 1 of 1") for the same control cluster on every page count and alignment with common table pagination anatomy (Carbon-style: items per page, range, current page, navigation)
- Compact total label: `No results` / `1 result` / `{n} results` (full **Showing …** strings behind `BLUEPRINT_PAGINATION_RANGE_COPY` flags in code)
- Previous/Next navigation
- Footer typography: summary / counts use semantic **muted** text; “Rows per page” and “Page X of Y” use **foreground** + **medium** weight (see `agent-os/standards/frontend/admin-ui-patterns.md`, “Pagination color and typography”)

### Shared contract

Both components are **margin-free** (no external spacing on their root element). The parent wraps table + pagination in `<div className="flex flex-col gap-4">` to control the gap. `DataTable` does this automatically; custom table layouts must add the wrapper manually.

Both share the same responsive `<nav aria-label="Pagination">` layout via `components/data-table/table-pagination-shared.tsx` (`TablePaginationShell`, `RowsPerPageSelect`, `TablePaginationNumberedRail` for the Prev | numbers | Next cluster). Only `DataTablePagination` and `CursorPagination` are public APIs. Visual contract: `px-2`, margin-free root; when rows-per-page is on, it is hidden below `lg`; summary + numbered rail + nav scale with breakpoints. Details: `agent-os/standards/frontend/admin-ui-patterns.md`.

**Anti-pattern (do not do):**

```tsx
// BAD — component owns its external spacing; breaks when reused in different contexts
<nav aria-label="Pagination" className="flex items-center justify-between px-2 pt-4">
```

**Correct pattern:**

```tsx
// GOOD — parent controls gap; pagination component is spacing-agnostic
<div className="flex flex-col gap-4">
  <div className="rounded-md border"><Table /></div>
  <CursorPagination ... />
</div>
```

## Why not use estimated count (`pg_class.reltuples`) for audit log?

- Only reflects unfiltered total (useless when filters are active)
- Stale between autovacuum runs
- Would require displaying "~N" with a tilde, creating UX confusion
- Adds complexity for marginal value

## Why not unify into one component?

The APIs are fundamentally different:

- Offset needs: `pageIndex`, `pageSize`, `totalCount`, `pageCount`
- Cursor needs: `hasPrevious`, `hasNext`, `onPrevious`, `onNext`

A single component with conditional props would be a premature abstraction with a confusing interface.

## Consequences

- Two pagination components to maintain (low cost: both are under 50 lines)
- Visual difference between admin pages (offset shows more controls than cursor). This is intentional and expected.
- New append-only tables (activity feeds, notification logs) should use `CursorPagination`
- New bounded tables (products, orders, team members) should use `DataTablePagination`

## References

- Standard: `agent-os/standards/frontend/admin-ui-patterns.md` (Pagination Components section)
- Standard: `agent-os/standards/database/cursor-pagination.md` (decision table)
- Standard: `agent-os/standards/frontend/spacing-scale.md` (pagination nav spacing)
- Components: `components/data-table/data-table-pagination.tsx`, `components/data-table/cursor-pagination.tsx`
