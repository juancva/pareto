# Data Table Interactivity

Every data table must ship with comprehensive search, sortable column headers, and structured filters. Offset tables get all three; cursor tables get filters only (sort is baked into keyset).

## Search

Pareto column selection: search the 1-3 human-readable identifier columns per table (name, email, title, reference code). Skip booleans, enums, timestamps, UUIDs.

### BAD

```tsx
{
  /* Generic placeholder tells users nothing */
}
<Input placeholder="Search..." aria-label="Search" />;
```

### GOOD

```tsx
<SearchInput
  placeholder="Search by name or email..."
  aria-label="Search users"
  value={search}
  onChange={handleSearch}
/>
```

### Search requirements

- Placeholder MUST describe searchable fields (up to 3): `"Search by name or email..."`
- X clear button visible when input has value; Escape key clears input
- 300ms debounce before triggering server-side filtering
- Page MUST reset to 1 (offset) or cursor stack reset (cursor) on search change
- RPC pattern: single `p_search text DEFAULT NULL` fanned out to `OR ILIKE` across columns. Escape ILIKE wildcards (`\`, `%`, `_`)
- `aria-label="Search [resource]"` on the input
- `role="status"` live region on the **table container** (not inside SearchInput) for no-results announcement
- Database: add `pg_trgm` GIN index when table exceeds ~5K rows (see `database/search-progressive-upgrade`)

### Empty states (search and filter)

Two distinct states are mandatory:

| State                    | Message pattern     | CTA                                  |
| ------------------------ | ------------------- | ------------------------------------ |
| Truly empty (no records) | "No [resource] yet" | Primary action ("Create [resource]") |
| Filtered with no matches | "No matches found"  | "Clear filters" (secondary)          |

Never show the same message for both. A "Clear all filters" button MUST appear when any filter is active.

## Sort

### BAD

```tsx
// Plain string header with no sort interaction
{ header: "Name", accessorKey: "firstName" }
```

### GOOD

```tsx
// Sortable column with visual indicator
{
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title="Name" />
  ),
  accessorKey: "firstName",
}
```

### Sort requirements

- Offset tables: every data column SHOULD be sortable via column header click (exceptions: action columns, complex composite columns)
- Use `DataTableColumnHeader` component with chevron indicators (asc/desc/unsorted)
- Sort state persisted in URL via nuqs (`sort_by`, `sort_dir` params)
- Sort change MUST reset page to 1
- RPC must accept `p_sort_by text DEFAULT 'created_at'` and `p_sort_dir text DEFAULT 'desc'`
- **SQL injection prevention:** RPC MUST use `CASE p_sort_by WHEN ... THEN ... END` pattern per type group. NEVER concatenate sort params into dynamic SQL
- Cursor tables: sort is fixed (baked into keyset). This is expected, not a gap
- Non-table views (card grids, kanban): use toolbar dropdown for sort, not column headers. Never use both

## Filter

- Enum/status fields: dropdown Select filters (not text search)
- Date fields: date range picker
- All filters in URL state (nuqs), kebab-case param names
- Toolbar order: search input first, filters second, action buttons right-aligned

## Rules

1. Every offset-paginated table MUST have a search input with descriptive placeholder
2. Cursor tables MAY skip search if they use only faceted filters (e.g., audit logs)
3. Column sorting is opt-out (disabled per column), not opt-in
4. Page/cursor resets on ANY filter, search, or sort change
5. Empty states must differentiate filtered vs truly empty
6. Sort params in RPCs must use CASE/WHEN allowlist, never string concatenation

## See also

- `frontend/admin-ui-patterns` -- toolbar layout, pagination components, error states
- `frontend/url-state-management` -- nuqs patterns, debounce, kebab-case params
- `database/search-progressive-upgrade` -- ILIKE vs tsvector vs pg_trgm decision tree
- `frontend/pagination` -- offset vs cursor, response envelope
- `frontend/async-ui-states` -- loading, error, empty, success states
