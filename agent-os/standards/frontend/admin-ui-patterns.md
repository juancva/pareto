# Admin UI Patterns

Patterns for admin portal pages: user management, audit logs, settings, and role-based views.

## Role Badges

Use the Badge component with semantic variant mapping. Never hardcode colors.

| Role/Status | Badge Variant |
| ----------- | ------------- |
| admin       | default       |
| standard    | secondary     |
| active      | default       |
| deactivated | destructive   |

Create a `getRoleBadgeVariant(role)` or `getStatusBadgeVariant(status)` helper in `lib/admin/utils.ts` to centralize the mapping.

## Action Confirmation

All destructive admin actions (deactivate user, change role, reset data) MUST use AlertDialog with:

- **Title** describing the action (e.g., "Deactivate User")
- **Description** including the user's email/name and consequences
- **Cancel + Confirm buttons** (Confirm uses destructive variant)
- **isPending state** on Confirm button showing "Processing..." text

Never use `window.confirm()` or plain Dialog for destructive actions.

## Audit Log Viewer

- **Cursor pagination** (never offset) for append-only tables
- **Filter bar** with nuqs URL state for all filter params
- **Sheet side panel** for detail view (not expandable rows, not modal Dialog)
- **Badge variants for action types:**

| Action Category      | Badge Variant     |
| -------------------- | ----------------- |
| created, signup      | success (default) |
| updated, changed     | warning (outline) |
| deleted, deactivated | destructive       |

Extract `getActionVariant(action)` to `lib/admin/utils.ts`.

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
<div className="flex flex-wrap items-center gap-3 pb-4">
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

Two pagination components exist. Choose based on the backend pagination strategy:

| Component             | File                                              | When to use                                                                                              |
| --------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `DataTablePagination` | `components/data-table/data-table-pagination.tsx` | Offset pagination: "Rows per page" + "Page X of Y" + Previous/Next                                       |
| `CursorPagination`    | `components/data-table/cursor-pagination.tsx`     | Cursor pagination: Previous/Next + optional "Rows per page" selector (append-only tables like Audit Log) |

Both are margin-free components (no external spacing). The PARENT wraps table + pagination in `<div className="flex flex-col gap-4">` to control spacing. `DataTable` does this automatically; custom table layouts must add the wrapper manually.

`CursorPagination` accepts optional `pageSize` + `onPageSizeChange` props to show a "Rows per page" selector (matching `DataTablePagination` visually). Pass these props when the page size should be user-configurable and stored in URL state (e.g., `?page-size=20` via nuqs).

**Never** inline a custom `<nav>` with Previous/Next buttons in a page component. Always use one of the two components above.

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
