---
TITLE: Search
AI_CONTEXT: Load when implementing full-text search, filtering, or sorting.
DEPENDENCIES:
  - ../../architecture/technical-inventory/db-functions.md
TECH:
  - supabase
  - nextjs
STATUS: not-implemented
---

# Search

Not implemented yet. Document here when search is built.

## What to Document

- Search architecture: Postgres full-text search, tsvector, or external (Algolia, Typesense)
- Indexing strategy: which fields, GIN indexes, ts_rank
- Filter/sort: compound filters, sort options, URL state
- Debounce: input debounce timing, optimistic results
- Empty states: no results, suggestions, recent searches
- Performance: pagination with search, index maintenance

## Related Standards

- See `agent-os/standards/database/search-progressive-upgrade.md`
