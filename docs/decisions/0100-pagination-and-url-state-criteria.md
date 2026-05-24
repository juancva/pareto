# ADR-0100: Pagination Strategy + URL State Management Criteria

**Status:** Accepted
**Date:** 2026-05-19
**Deciders:** juancva
**Tech:** frontend, nextjs, supabase

## Context

The codebase ships with two pagination components (`DataTablePagination` for offset, `CursorPagination` for cursor) and two URL-state mechanisms (`nuqs` via `useQueryState`, Next.js `useSearchParams`). After the 2026-05-19 pattern audit, three observations:

1. Three production tables exist: `admin/users` (offset), `admin/audit-logs` (cursor), `admin/settings` (no pagination). The choice between offset and cursor has been made ad-hoc per table, with no written criterion. Future features (notifications inbox, marketplace listings, e-commerce orders) will face the same decision repeatedly.
2. The codebase has zero `nuqs` imports today. URL state is read via `useSearchParams` (one-shot ephemeral reads for auth callbacks) but never written stately for filters or pagination. New list features will inevitably need filter persistence; the question of `nuqs` vs `useSearchParams` will recur.
3. ADR-0049 already covers the component shape (which pagination UI to use), but not the strategy choice (offset vs cursor) or the URL-state library choice.

A short, prescriptive ADR removes this from the per-feature decision surface.

## Decision

### Pagination strategy

| Use case | Strategy | Component | Rationale |
|---|---|---|---|
| Bounded admin tables where total row count is small (< 50K rows) and user navigates by page numbers | **Offset** | `DataTablePagination` | "Page X of Y" is the user expectation; offset is acceptable up to ~50K rows without index pressure |
| Append-only feeds, logs, activity streams (audit logs, notifications, transactions, listings) | **Cursor** | `CursorPagination` | Stable ordering under concurrent writes; constant query cost regardless of depth |
| Tables that may grow past 50K rows during a fork's lifecycle | **Cursor from day one** | `CursorPagination` | Migrating offset → cursor mid-life requires UI changes; preempt the cost |

**Hard rule:** any list backed by `created_at DESC, id DESC` ordering must use cursor. Any list with a user-facing "Page 3 of 17" affordance must use offset.

### URL state management

| Use case | Mechanism | Why |
|---|---|---|
| **Stateful filters, search query, pagination cursor/page** that persist across navigation and should be bookmarkable | `nuqs` (`useQueryState`, `useQueryStates`) | Bidirectional sync; debouncing; type coercion; works with App Router |
| **Read-once ephemeral params** (auth callback `code`, `return-url`, OAuth `state`, one-time tokens) | Next.js `useSearchParams` | Read on mount, never written back; no bidirectional sync needed; lighter |

**Hard rule:** if you call `router.replace(searchParams)` or any equivalent of "write back to URL", use `nuqs`. If you only `searchParams.get()` once at mount, use `useSearchParams`.

## Consequences

**Positive:**
- New list features have one place to look for the strategy answer
- Forks inherit a written criterion instead of having to read three example tables and reverse-engineer the rule
- The `nuqs` introduction (when the first stateful-filter feature ships) has a sanctioned home, instead of being introduced as ad-hoc complexity

**Negative:**
- Slightly more friction at design time (developers must consult this ADR for non-obvious cases)
- The 50K threshold is heuristic; some fork projects may want to set their own and would need to amend the ADR

**Compliance check at write time:** rule `~/.claude/rules/realtime-by-default.md` and `agent-os/standards/frontend/pagination.md` reference this ADR; new pagination implementations must cite which row of the table above they map to.

## Related

- ADR-0049: pagination component patterns (which UI to use)
- Standard: `agent-os/standards/frontend/pagination.md`
- Standard: `agent-os/standards/database/cursor-pagination.md`
- Standard: `agent-os/standards/database/count-strategies.md`
- Standard: `agent-os/standards/frontend/url-state-management.md` (extended in this audit with the nuqs-vs-useSearchParams split)
- Doc: `docs/architecture/patterns/admin-table-pagination.md`
