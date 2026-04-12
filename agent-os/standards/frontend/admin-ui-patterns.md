# Admin UI Patterns

Patterns for admin portal pages: user management, audit logs, settings, and role-based views.

## Badge Color Strategy

**Principle: color = exception, neutral = expected state.** Color draws the eye; use it only for states that need attention. The normal/default state should be neutral so exceptions stand out.

### Role and status badges

| Role/Status | Badge Variant | Rationale                           |
| ----------- | ------------- | ----------------------------------- |
| admin       | default       | Privileged role, worth highlighting |
| standard    | secondary     | Normal role, neutral                |
| active      | outline       | Default state, should not compete   |
| deactivated | destructive   | Exception worth highlighting        |

Create a `getRoleBadgeVariant(role)` or `getStatusBadgeVariant(status)` helper in `lib/admin/utils.ts` to centralize the mapping.

## Action Confirmation

All destructive admin actions (deactivate user, change role, reset data) MUST use AlertDialog with:

- **Title** describing the action (e.g., "Deactivate user")
- **Description** including the user's email/name and consequences
- **Cancel + Confirm buttons** (Confirm uses destructive variant)
- **isPending state** on Confirm button showing "Processing..." text

Never use `window.confirm()` or plain Dialog for destructive actions.

## Audit logs viewer

Screen label: **Audit logs** (nav, `PageShell` `title`, metadata), in **sentence case** per `frontend/ui-text-capitalization`. List screens default to **plural** when they show rows from one table; **Audit logs** is not a universal rule for every admin page (settings, dashboards, “User management”, etc.). See `global/naming-conventions` → **UI copy (admin screens)** for defaults and exceptions. **Canonical pathnames:** `lib/routes.ts` (`ADMIN_ROUTES`, `PORTAL_ROUTES`); use them for sidebar URLs and any `router.push` to admin/portal pages.

- **Cursor pagination** (never offset) for append-only tables
- **Search input** mandatory (audit logs are investigation tools). Placeholder: "Search by user, action, or ID...". UUID-searchable (both audit log ID and entity ID) per `frontend/table-filter-patterns`.
- **Filter bar** with nuqs URL state for filter params (**`page-size`** is omitted while rows-per-page UI is off; see `docs/architecture/patterns/admin-table-pagination.md`). Layout thresholds per `frontend/table-filter-patterns`.
- **Sheet side panel** for detail view (not expandable rows, not modal Dialog)
- **Badge variants for action types:** all action badges use `secondary` (uniform neutral). Audit logs can have many distinct action types; using a single neutral variant avoids color noise and lets the badge text carry the meaning. Color is NOT used to signal severity on action type badges because actions are not inherently good or bad in isolation.

Extract `getActionVariant(action)` to `lib/admin/utils.ts` (always returns `"secondary"`).

## Shared Admin Utils

Extract repeated helpers to `lib/admin/utils.ts`:

- `getActionVariant(action)`: maps audit action types to Badge variants
- `getRoleBadgeVariant(role)`: maps user roles to Badge variants
- `getStatusBadgeVariant(status)`: maps account status to Badge variants
- `getInitials(name)`: extracts initials for Avatar fallback

Avoid duplicating formatting or display logic across column definitions or page components.

## Server Actions for Audit Logging

Client components cannot call `logAudit()` (server-only RPC) directly. Use the server action bridge pattern:

```
Client Component -> Server Action (logAdminAction) -> logAudit() RPC
```

Never import `logAudit` in a `"use client"` file. Always go through a server action.

## Admin Settings Tabs

- Use nuqs `?tab=` URL state from day one (never useState for tab selection)
- Tab values use kebab-case matching the tab name (e.g., `roles-permissions`)
- Read-only tabs (like Roles and Permissions per ADR-0046) use Table + Badge + Tooltip with no interactive controls
- Each tab content is a separate component for code splitting

## React Query for Admin Hooks

- **User list** (actively managed data): use `CACHE_TIERS.FRESH` staleTime
- **Audit logs** (historical, append-only): use `CACHE_TIERS.STABLE` staleTime
- Every mutation must invalidate related queries AND log the audit action in `onSuccess`
- Pair invalidation with the audit log call so they always stay in sync

## Error State Handling

Every React Query hook usage in admin tables MUST handle `isError` state with user-friendly error UI. The three required states for any admin data table:

1. **Loading**: skeleton rows or spinner
2. **Error**: descriptive message with retry action
3. **Empty**: guidance message (e.g., "No users match your filters")

Not handling `isError` is a bug, not a nice-to-have.

## Toolbar Layout

Admin table pages combine search and filters in a single row above the data table.

```tsx
<div className="flex flex-wrap items-start gap-3">
  <SearchInput onChange={handleSearch} />
  <Select ...>Filter A</Select>
  <Select ...>Filter B</Select>
</div>
```

- Search input comes first (primary action, most frequent use)
- Filter dropdowns follow after search
- `flex-wrap gap-3` stacks on narrow viewports naturally
- Domain-specific filters are composed externally in the page/table component, NOT inside the generic DataTable or DataTableToolbar
- Debounce search input (300ms) before triggering server-side filtering
- See `spacing-scale.md` for full toolbar spacing tokens

## Pagination Components

**DAC runbook (flags, files, restore checklists):** `docs/architecture/patterns/admin-table-pagination.md`.

Two pagination components exist. Choose based on the backend pagination strategy:

| Component             | File                                              | When to use                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DataTablePagination` | `components/data-table/data-table-pagination.tsx` | Offset: **numbered rail** at all breakpoints via `getOffsetPaginationItems` (`pageCount === 0`: no page buttons; `=== 1`: single active **1**; `> 1`: ellipsis pattern). **`PaginationLinkButton`** + **Previous/Next** buttons; current page click is **no-op**. Compact total when `totalCount` set (full **"Showing …"** behind a flag; search **`BLUEPRINT_PAGINATION_RANGE_COPY`**)      |
| `CursorPagination`    | `components/data-table/cursor-pagination.tsx`     | Cursor: same **numbered rail** shell as offset via **`TablePaginationNumberedRail`** (`pageDepth` = stack depth). Virtual page count from **`getCursorVirtualPageCount`**; only **±1** page chips are actionable (far chips disabled; no random access). Same count style when `currentCount` set; optional rows-per-page when **`SHOW_ADMIN_ROWS_PER_PAGE_SELECT`** is true and props passed |

### Offset numbered rail (`DataTablePagination`)

The **summary** line (left) carries range copy (**`Showing …`** or compact totals). The **control cluster** uses **shadcn-style page links** (as buttons): Prev | numbers (+ ellipsis) | Next. **`pageCount === 0`** (empty server page list): no numeric buttons, Prev/Next disabled. **`pageCount === 1`**: one **active** `1` chip so the rail is visible. **Multi-page:** same ellipsis windowing as `getOffsetPaginationItems`; **last-page chip is conditionally suppressed** when the active page is far from the end (`pagesAfterNeighborhood > siblingCount + 2`), producing compact rails like `1 … 7 8 9` instead of `1 … 7 8 9 … 20`. Clicking the **already active** page does nothing (avoids redundant fetches). Previous/Next text is **always visible** at all breakpoints (overridden via `[&_span]:block` in `TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS`). Full **"Showing X to Y of Z"** strings remain behind **`USE_FULL_OFFSET_PAGINATION_RANGE_LABEL`** / **`USE_FULL_CURSOR_PAGINATION_RANGE_PREFIX`**; search **`BLUEPRINT_PAGINATION_RANGE_COPY`**.

Both are margin-free components (no external spacing). The PARENT wraps table + pagination in `<div className="flex flex-col gap-4">` to control spacing. `DataTable` does this automatically; custom table layouts must add the wrapper manually.

Shared markup lives in `components/data-table/table-pagination-shared.tsx` (not exported from the data-table barrel). **DRY:** **`TablePaginationSummaryText`** wraps the left summary (same `text-muted-foreground`, `truncate`, `min-w-0` for offset + cursor + row selection). **`TablePaginationNumberedRail`** composes Prev + **`TablePaginationOffsetPageItems`** + Next with **`TABLE_PAGINATION_PREV_NEXT_TOUCH_CLASS`**. Optional **`canActivatePageIndex`** gates numbered buttons (cursor mode). **`TablePaginationPrevNext`** remains for prev/next-only layouts without a middle rail.

### Rows per page UI and fixed page size (Blueprint)

- **`SHOW_ADMIN_ROWS_PER_PAGE_SELECT`** (`table-pagination-shared.tsx`): when **`false`**, `RowsPerPageSelect` renders nothing; pagination logic and RPCs still use **`FIXED_ADMIN_TABLE_PAGE_SIZE` (10)**. Repo search: **`BLUEPRINT_ADMIN_ROWS_PER_PAGE_UI`** (comment anchor).
- When the selector is **`false`**, use **`FIXED_ADMIN_TABLE_PAGE_SIZE`** for RPCs. When **`true`**, keep **`page-size`** in nuqs for **Users** and **Audit logs** so the URL matches the fetch.
- When you set **`SHOW_ADMIN_ROWS_PER_PAGE_SELECT`** to **`true`**, pass **`pageSize` + `onPageSizeChange`** into **`CursorPagination`**, and align **`DataTable`** initial **`pageSize`** (and **`paginationSeed`**) with your default.

When the selector is on, it stays **`hidden` below `lg`** (1024px) as before.

**Never** inline a custom `<nav>` with Previous/Next buttons in a page component. Always use one of the two components above.

### Admin table pagination layout (responsive)

These rules follow `responsive-design-patterns.md` (mobile-first) and progressive disclosure: **hide rows-per-page below `lg`** so narrow viewports (phone and tablet with sidebar) show summary + page + nav without truncating the count. The active page size still applies; users change it from large screens. **Dense admin tables** (e.g. Users) may hide optional columns until `lg` as well (e.g. `joined` with `meta.hideBelowLg`) so the table does not horizontal-scroll while the main column has spare whitespace.

Icon-only nav buttons use **square touch targets** with `items-center justify-center`, `leading-none`, and **block** SVGs to avoid baseline offset.

**Distribution:** Prefer **`justify-between`** on the shell (summary flexes with `min-w-0`, controls `shrink-0`). Summary uses `basis-full` below `lg` (full width on its own line) and `flex-1 basis-0` from `lg` up (shares line with controls). This prevents truncation on tablet where sidebar consumes ~300px.

**Touch targets:** Previous/Next keep **44px minimum** hit area below `lg`; compact `h-8` text+icon buttons from `lg` up.

### Large page count adaptations (>= 100 pages)

When `pageCount >= 100` (tables with thousands of rows), the pagination rail adapts to prevent overflow:

| Adaptation                | All breakpoints                                       | Mobile only                   |
| ------------------------- | ----------------------------------------------------- | ----------------------------- |
| `siblingCount`            | `0` (no neighbor pages shown)                         | `0`                           |
| Page anchors (first/last) | Shown: `1 ... [current] ... 101,001`                  | Hidden: only `[current]` chip |
| Number formatting         | Locale separators via `formatPageNumber()`: `101,000` | Same                          |

**Page chip sizing:** All `PaginationLinkButton` chips use `size="default"` with `h-9 min-w-9 px-2` so they keep a square shape for 1-2 digit numbers but grow gracefully for large numbers.

**Rail wrapping:** `PaginationContent` uses `flex-nowrap` in the numbered rail to prevent line breaks. The page item reduction above ensures content fits.

### Pagination color and typography (Blueprint)

**Research (condensed):** IBM Carbon’s pagination **style** uses **`$text-secondary`** for the **range** (“page range of total items”) and **`$text-primary`** for control-adjacent copy; the table-attached pagination bar uses **body-compact, regular (400)** for that bar’s text. Semibold for a **selected page number** appears in Carbon’s **pagination nav** variant (numbered page tabs), not in the classic data-table footer bar. GitHub Primer and similar systems stress **contrast (WCAG AA)** on controls and **clear disabled states**, not accent colors for counts.

**Blueprint standard (semantic tokens, no hardcoded grays):**

| Zone               | Role                                                                                                                              | Classes / rule                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Summary**        | Compact total (`1 result`, `{n} results`), “No results”, row-selection count                                                      | `text-muted-foreground` + `text-xs sm:text-sm` + `font-normal`                                                                 |
| **Control labels** | “Rows per page”; page numbers are `PaginationLinkButton` (no separate “Page X of Y” span)                                         | `text-foreground` + `text-sm` + `font-medium` where applicable                                                                 |
| **Prev / Next**    | `ghost` `Button` (shadcn pagination pattern); disabled uses component default                                                     | Do not add custom gray on disabled text (keep shadcn/Radix behavior)                                                           |
| **Page numbers**   | Active: `PaginationLinkButton` **`outline`**; inactive: **`ghost`**. First-page chip (inactive): `text-muted-foreground` override | `aria-current="page"` on the active control                                                                                    |
| **Accent color**   | —                                                                                                                                 | **Do not** use primary/accent color for counts or page numbers in the footer; hierarchy is **muted vs foreground**, not chroma |

**Do not** bold only the current page digit inside “Page 3 of 10” or only the numbers in the range line: emphasis should stay consistent and not depend on weight for meaning (accessibility and visual calm).

Implemented in `components/data-table/data-table-pagination.tsx`, `cursor-pagination.tsx`, and `table-pagination-shared.tsx`.

## UUID Search

All admin tables follow the project-wide default: `id::text ILIKE` in every search RPC. See `frontend/table-filter-patterns` (UUID in Search) for the full rule, opt-out criteria, and implementation pattern.

## See also

- `frontend/data-table-interactivity` -- search input requirements, column header sorting, empty state differentiation, SQL sort injection prevention
- `frontend/table-filter-patterns` -- filter layout thresholds (inline vs hybrid vs sheet), UUID search rules, component selection, mobile responsive patterns

## Column Width Constraints

All admin table columns with text content (names, emails, entity IDs) must use `min-w-0` + `truncate` on flex containers to prevent columns from expanding beyond intended width.

```tsx
<div className="flex min-w-0 items-center gap-3">
  <Avatar className="size-8 shrink-0">...</Avatar>
  <div className="flex min-w-0 flex-col">
    <span className="truncate text-sm font-medium">{name}</span>
    <span className="text-muted-foreground truncate text-xs">{email}</span>
  </div>
</div>
```

Action columns should use `header: () => <span className="sr-only">Actions</span>` for a11y (screen reader label without visual header text expanding the column).
