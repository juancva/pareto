---
ID: ADR-0055
TITLE: Search Input Minimum 3 Characters Standard
AI_CONTEXT: Load when implementing or reviewing SearchInput usage, pg_trgm indexes, or search UX patterns.
DEPENDENCIES:
  - ../../agent-os/standards/frontend/data-table-interactivity.md
  - ../../agent-os/standards/database/search-progressive-upgrade.md
TECH:
  - nextjs
  - supabase
---

# 0055. Search Input Minimum 3 Characters Standard

**Date:** 2026-04-03
**Status:** accepted

## Context

Performance testing with 1M audit log rows revealed that `SearchInput` fired server-side queries on every keystroke (after 300ms debounce) with no minimum character gate. This caused two problems:

1. **pg_trgm hard constraint:** GIN trigram indexes use 3-character sequences. Queries with fewer than 3 characters produce no useful trigrams, causing the index to degrade to a full scan on 1M+ row tables.
2. **UX convention:** SaaS admin tools (GitHub, Linear, Notion) universally enforce a 3-character minimum for server-side search. Single-character queries return too many results to be useful.

EXPLAIN ANALYZE confirmed: 3+ character searches on trgm-indexed columns complete in < 1ms on 1M rows. Sub-3-character queries bypass the index entirely.

## Decision

Standardize `minLength={3}` as the default for all `SearchInput` instances backed by pg_trgm indexes.

**Behavior rules:**

- Empty string ("") always fires (clears filter, shows all results)
- 1-2 characters: do NOT fire callback; show passive hint ("Type at least 3 characters") in `text-muted-foreground text-xs`
- 3+ characters: fire callback after 300ms debounce (existing behavior)
- Deleting from 3+ back to 1-2: fire callback with "" to clear stale results
- X clear / Escape: fire callback with "" immediately (bypass minLength)

**Implementation:** `minLength` prop on `SearchInput` component with default value of 3. Fixed-height hint wrapper (`min-h-5`) prevents layout shift.

## Alternatives Considered

1. **No minimum, rely on debounce only:** Rejected. Debounce reduces frequency but still sends degenerate queries. 300ms debounce with 1-char input on 1M rows = full scan every keystroke pause.
2. **Backend-side minimum (ignore short queries in RPC):** Rejected. Worse UX: user types 2 chars, waits, sees no results with no explanation. Frontend hint is better feedback.
3. **minLength={2}:** Rejected. pg_trgm trigrams are 3 characters by definition. 2-char queries still produce no useful trigrams.

## Consequences

- All `SearchInput` consumers get the behavior automatically (prop defaults to 3)
- Exact-match filters (dropdowns, enums) are unaffected (no length constraint)
- Standards updated: `frontend/data-table-interactivity` (UI requirement), `database/search-progressive-upgrade` (pg_trgm section)
- Future tables with pg_trgm indexes inherit the gate without additional work
