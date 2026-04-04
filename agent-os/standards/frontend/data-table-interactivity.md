# Data Table Interactivity

Every data table must ship with search, sortable column headers (offset tables), and structured filters. Search is mandatory on ALL tables (offset and cursor). Sort on cursor tables is fixed (baked into keyset). See `frontend/table-filter-patterns` for filter layout decisions and component selection.

## Search

Pareto column selection: search the 1-3 human-readable identifier columns per table (name, email, title, reference code) PLUS the primary key UUID. Skip booleans, enums, timestamps. UUID search (`id::text ILIKE`) is the default for all tables; opt out only when the table is purely consumer-facing and users never interact with IDs (rare in SaaS/admin apps). See `frontend/table-filter-patterns` for the full decision framework.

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
  placeholder="Search by name, email, or ID..."
  aria-label="Search users"
  defaultValue={search}
  onChange={handleSearch}
  minLength={3}
/>
```

### Search requirements

- Placeholder MUST describe searchable fields (up to 3): `"Search by name, email, or ID..."`
- X clear button visible when input has value; Escape key clears input
- 300ms debounce before triggering server-side filtering
- **Minimum 3 characters** before triggering server-side search (`minLength` prop, default 3). pg_trgm indexes need 3-char trigrams for selectivity; shorter queries degrade to full scans. Show passive hint (`text-muted-foreground text-xs`) when below threshold. Empty string always fires (clears filter). See `database/search-progressive-upgrade`.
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

## Search Input Stability

The filter toolbar (SearchInput + filters) must stay mounted during loading. If the table component uses an early-return pattern (`if (isLoading && !data) return <Skeleton>`), the backing `useQuery` hook MUST use `placeholderData: (prev) => prev` so that `data` retains old data while a new query loads.

**Why:** When search fires and the query key changes, React Query sets `data = undefined` for the new key. If `!data` is in the early-return guard, the toolbar unmounts and the input loses focus — exactly after the debounce threshold is reached.

```ts
// GOOD: backing hook
return useQuery({
  queryKey: adminKeys.list(filters),
  queryFn: fetchFn,
  staleTime: CACHE_TIERS.STABLE,
  placeholderData: (prev) => prev, // keeps toolbar mounted during filter changes
});
```

```tsx
// GOOD: table component
if (isLoading && !data) return <DataTableSkeleton />; // only fires on FIRST page load
// After first load, data is always defined (even while loading new page) -> toolbar stays mounted
return (
  <>
    <SearchInput ... />
    <Table ... />
  </>
);
```

**Rule:** Never render the search input inside a branch that gets replaced by a skeleton. The toolbar is always above the skeleton. The skeleton only replaces the table body, not the filter bar.

### SearchInput defaultValue sync guard

If `SearchInput` (or any controlled input with an external `defaultValue`) uses a `useEffect([defaultValue])` to sync URL state into local state, that effect MUST be guarded against overwriting the user's active input:

```tsx
// BAD: clears input when URL changes while user is typing
useEffect(() => {
  setValue(defaultValue);
}, [defaultValue]);

// GOOD: only syncs from URL when the input is NOT focused
useEffect(() => {
  if (document.activeElement !== inputRef.current) {
    setValue(defaultValue);
  }
}, [defaultValue]);
```

**Why:** The `droppedBelowThreshold` logic clears the URL (calls `onChange("")`) when the user deletes back below `minLength`. This triggers a `defaultValue` prop change (`"abc"` → `""`). Without the focus guard, the `useEffect` overwrites the user's current input (e.g., `"ab"`) with `""`, clearing the field while they're still typing.

## Rules

1. Every data table (offset AND cursor) MUST have a search input with descriptive placeholder. Exception: pure notification/activity feeds only.
2. Column sorting is opt-out (disabled per column), not opt-in
3. Page/cursor resets on ANY filter, search, or sort change
4. Empty states must differentiate filtered vs truly empty
5. Sort params in RPCs must use CASE/WHEN allowlist, never string concatenation
6. Backing `useQuery` hooks for searchable tables MUST use `placeholderData: (prev) => prev` to preserve toolbar mounting during filter transitions.

## See also

- `frontend/admin-ui-patterns` -- toolbar layout, pagination components, error states
- `frontend/url-state-management` -- nuqs patterns, debounce, kebab-case params
- `database/search-progressive-upgrade` -- ILIKE vs tsvector vs pg_trgm decision tree
- `frontend/pagination` -- offset vs cursor, response envelope
- `frontend/table-filter-patterns` -- filter layout thresholds, UUID search rules, component selection, mobile patterns
- `frontend/async-ui-states` -- loading, error, empty, success states
