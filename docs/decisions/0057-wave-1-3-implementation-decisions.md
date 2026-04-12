# ADR-0057: Wave 1-3 Boilerplate Implementation Decisions

**Date:** 2026-04-04
**Status:** Accepted
**Context:** Decisions made during Waves 1-3 of the medprosshare-derived boilerplate improvements.

## Decision 1: No Sticky Table Headers

**Context:** Wave 3 added `position: sticky; top: 0` to `TableHeader` in `components/ui/table.tsx`.

**Problem:** `position: sticky` does not work when an ancestor has `overflow-x: auto`, which the Table component's scroll wrapper has. The header stayed in place horizontally but did not stick vertically.

**Decision:** Revert sticky header. Admin tables use pagination (10-25 rows visible), so long vertical scroll where sticky headers add value does not occur.

**Alternatives considered:**

- Move sticky to the scroll container (breaks horizontal scroll behavior)
- Use `@tanstack/react-virtual` (overkill for current table sizes)
- CSS `overflow: clip` on parent (breaks horizontal scroll entirely)

**Revisit when:** A table needs 50+ visible rows without pagination (export view, timeline).

## Decision 2: Escape LIKE Characters Instead of Stripping

**Context:** `sanitizeSearchQuery()` in `lib/utils/sanitize.ts` initially stripped `%`, `_`, and `\` from search queries.

**Problem:** Stripping `_` silently mutates user input. A search for `user_name` becomes `username`, returning wrong results. The user has no feedback that their query was altered.

**Decision:** Escape LIKE special characters (`\%`, `\_`, `\\`) instead of removing them. The query reaches the database intact; special characters are treated as literals.

**Trade-off:** Escaped strings are slightly longer. Negligible impact.

## Decision 3: Edge Function Invoker Returns RORO Instead of Throwing

**Context:** `invokeEdgeFunction()` in `lib/supabase/edge.ts` initially threw `EdgeFunctionError` on failure.

**Problem:** Throwing bypasses the RORO (Receive an Object, Return an Object) pattern used elsewhere in the codebase. Callers must use try/catch instead of destructuring `{ data, error }`. Raw error messages from the Supabase SDK were forwarded to the client (information leak).

**Decision:** Return `{ data: null, error: { code, message } }` on failure. Log the raw error server-side via `console.error`. Return a generic user-facing message. `EdgeFunctionError` class kept as export for callers who need structured error info.
