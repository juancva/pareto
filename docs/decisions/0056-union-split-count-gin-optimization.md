---
TITLE: UNION Split COUNT for GIN Index Activation
AI_CONTEXT: Load when optimizing multi-table search queries with ILIKE, or when COUNT performance degrades on large tables.
TECH: [database, supabase]
---

# ADR-0056: UNION Split COUNT for GIN Index Activation

**Date:** 2026-04-04
**Status:** Active

## Context

`get_admin_audit_logs` search filters span two tables: `audit_logs` (action, entity_type, entity_id) and `profiles` (first_name, last_name, email). Both tables have GIN trigram indexes. The search uses OR across all 7 ILIKE conditions in a single LEFT JOIN query.

On 1M audit_logs rows, filtered COUNT took ~2085ms because PostgreSQL used a Parallel Seq Scan instead of the GIN indexes. EXPLAIN ANALYZE revealed two root causes:

1. **`al.id::text ILIKE`**: runtime cast to text has no GIN index. One unindexable OR branch forces the planner to abandon GIN on all branches.
2. **OR across two joined tables**: even after fixing #1, conditions spanning `audit_logs` and `profiles` via LEFT JOIN prevent the planner from using GIN BitmapOr on either table. The planner cannot combine GIN bitmap scans across a join.

## Options Considered

1. **Single OR query with JOIN (status quo):** ~2085ms. GIN indexes exist but are never used.
2. **Subquery `user_id IN (...)`:** ~637ms. Eliminates the JOIN for COUNT but the `hashed SubPlan` within an OR still prevents GIN BitmapOr on audit_logs.
3. **UNION split:** ~210ms. Separates conditions by table. Part 1 queries audit_logs only (GIN BitmapOr active). Part 2 queries profiles (GIN BitmapOr) then joins with audit_logs. UNION deduplicates.
4. **Full-text search (tsvector):** Would be faster (~50ms) but requires maintaining tsvector columns, triggers, and a schema migration. Higher complexity for a boilerplate template.

## Decision

Use UNION split for the COUNT query when search is active. Keep the subquery approach for the data fetch (cursor index drives the scan; 17ms with LIMIT 21).

Three-case COUNT strategy:

- No filters: `pg_class.reltuples` (instant)
- Filters, no search: simple `COUNT(*)` without JOIN
- Search active: UNION split COUNT

Also: detect UUID-shaped input via regex and use exact equality (`al.id = p_search::uuid`) instead of `al.id::text ILIKE`.

## Consequences

**Positive:**

- 10x improvement on filtered search COUNT (2085ms to 210ms)
- 29x improvement on data fetch (500ms to 17ms)
- Existing GIN indexes are now actually used
- No new indexes, triggers, or schema changes required
- Pattern is reusable across any project with multi-table ILIKE search

**Negative:**

- UNION duplicates the filter conditions (date range, user_id, action, entity_type) in both subqueries. If filters change, two places must be updated.
- UNION deduplication (HashAggregate) adds ~10ms overhead vs UNION ALL, but correctness requires it.
- tsvector would be 2-4x faster for even larger tables (10M+), but adds maintenance complexity unsuitable for a boilerplate template.

## References

- `agent-os/standards/database/count-strategies.md` (UNION split section)
- `agent-os/standards/database/query-anti-patterns.md` (uuid::text ILIKE, multi-table ILIKE OR)
- `docs/database/supabase-foundation.md` (Section 8: Performance Patterns)
- Migration: `20260404005021_audit_logs_gin_union_count.sql`
