---
TITLE: Admin Table Pagination (Pareto)
AI_CONTEXT: Load when changing admin Users or Audit logs pagination, footer totals, rows-per-page visibility, FIXED_ADMIN_TABLE_PAGE_SIZE, or restoring full "Showing …" copy. Single runbook with file map, flags, and restore checklists. Search strings PARETO_PAGINATION_RANGE_COPY and PARETO_ADMIN_ROWS_PER_PAGE_UI.
DEPENDENCIES:
  - ../../decisions/0049-cursor-pagination-for-append-only-tables.md
  - .claude/skills/project-standards/reference/frontend-ui.md
  - .claude/skills/project-standards/reference/frontend-ui.md
TECH: [nextjs]
---

# Admin table pagination (Pareto)

## Why this doc exists

Footer behavior for **Users** (offset) and **Audit logs** (cursor) is controlled by a few flags and shared constants. This file is the **DAC runbook**: where to edit, what to search, and how to restore optional UI. Narrative standards and typography live in **`.claude/skills/project-standards/reference/frontend-ui.md`** (Pagination sections) and **`.claude/skills/project-standards/reference/frontend-ui.md`**.

## Repo search strings

Use these in the codebase (comments and this doc) so humans and AI can jump to the right place:

| String                                       | Purpose                                                                                                          |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **`PARETO_PAGINATION_RANGE_COPY`**        | Full **"Showing …"** footer wording (offset + cursor); toggle flags live next to this anchor in component files. |
| **`PARETO_ADMIN_ROWS_PER_PAGE_UI`**       | Rows-per-page `<Select>` visibility, fixed page size notes, and restore hints.                                   |
| **`TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS`** | Touch target + always-visible text override (`[&_span]:block`) for Prev/Next buttons in numbered rail.           |

## Source map

| What                                                                                        | File                                                                                     |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `SHOW_ADMIN_ROWS_PER_PAGE_SELECT`, `FIXED_ADMIN_TABLE_PAGE_SIZE`, `TABLE_PAGE_SIZE_OPTIONS` | `components/data-table/table-pagination-shared.tsx`                                      |
| Offset summary, numbered rail (`lg`+), `USE_FULL_OFFSET_PAGINATION_RANGE_LABEL`             | `components/data-table/data-table-pagination.tsx` + `lib/data-table/pagination-pages.ts` |
| Cursor summary + `USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX`                                  | `components/data-table/cursor-pagination.tsx`                                            |
| TanStack initial `pageSize`                                                                 | `components/data-table/data-table.tsx`                                                   |
| Users: RPC `pageSize`                                                                       | `components/admin/admin-users-table.tsx`                                                 |
| Audit: RPC `pageSize`, nuqs `page-size` when selector on                                    | `components/admin/admin-audit-log-table.tsx`                                             |
| Audit hook default `pageSize` when omitted                                                  | `lib/hooks/use-admin-audit-logs.ts`                                                      |

## Current behavior (summary)

| Topic                     | Behavior                                                                                                                                                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Footer total**          | Compact: `No results`, `1 result`, `{n} results`.                                                                                                                                                                                                                      |
| **Full range sentence**   | Off by default. Turn on with `USE_FULL_OFFSET_PAGINATION_RANGE_LABEL` / `USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX`.                                                                                                                                                     |
| **Rows per page UI**      | Off when `SHOW_ADMIN_ROWS_PER_PAGE_SELECT === false` (`RowsPerPageSelect` returns `null`).                                                                                                                                                                             |
| **Server page size**      | **`FIXED_ADMIN_TABLE_PAGE_SIZE` (10)** when the selector is off; otherwise nuqs **`page-size`** (Users + Audit).                                                                                                                                                       |
| **Offset page rail**      | `getOffsetPaginationItems`: **`pageCount === 0`** → no page buttons; **`=== 1`** → single **1** (active); **`> 1`** → ellipsis window. All breakpoints. Active page click is no-op.                                                                                    |
| **Cursor page rail**      | Same **`TablePaginationNumberedRail`** + `getOffsetPaginationItems` with **`getCursorVirtualPageCount(pageDepth, hasMore)`**. Pass **`pageDepth`** (e.g. `cursorStack.length`). Only **±1** numbered steps are enabled; farther chips are disabled (no random access). |
| **Pagination primitives** | **`PaginationLink`** (`<a>`) unchanged; TanStack uses **`PaginationLinkButton`** / **`PaginationPreviousButton`** / **`PaginationNextButton`** in `components/ui/pagination.tsx`.                                                                                      |

## Restore: rows per page + optional `?page-size=`

1. Set **`SHOW_ADMIN_ROWS_PER_PAGE_SELECT`** to **`true`** in `table-pagination-shared.tsx`.
2. **Audit logs:** add `"page-size": parseAsInteger.withDefault(10)` (or your default) to `useQueryStates` in `admin-audit-log-table.tsx`; pass **`pageSize`** and **`onPageSizeChange`** into **`CursorPagination`**; add **`filters["page-size"]`** back to the cursor-reset **`useEffect`** dependency array.
3. Align **`FIXED_ADMIN_TABLE_PAGE_SIZE`**, **`DataTable`** initial pagination, hook defaults, and RPC expectations.
4. Run **`pnpm exec vitest run`** on `tests/unit/hooks/use-admin-users.test.ts`, `tests/unit/hooks/use-admin-audit-logs.test.ts`, and `__tests__/admin/admin-ui.test.ts`.

## Restore: full "Showing X to Y of Z" copy

1. **`data-table-pagination.tsx`:** set **`USE_FULL_OFFSET_PAGINATION_RANGE_LABEL`** to **`true`** (restores `Showing 1 result` and `Showing A to B of C results`).
2. **`cursor-pagination.tsx`:** set **`USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX`** to **`true`** if you want **`Showing N result(s)`** on cursor pages.

## Related

- **ADR-0049:** `docs/decisions/0049-cursor-pagination-for-append-only-tables.md`
- **Component inventory:** `docs/architecture/technical-inventory/components.md` (`DataTablePagination`, internal `table-pagination-shared`)
