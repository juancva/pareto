# ADR-0029: Semantic Column Ordering (replaces FK-first grouping)

- **Status:** accepted
- **Date:** 2026-03-28
- **Relates to:** ADR-0028 (simplified role system), `agent-os/standards/database/column-ordering.md`

## Context

The `column-ordering` standard prescribed "PK, FKs, required, optional, audit" as the column group order. This caused two problems:

1. **ALTER TABLE limitation:** PostgreSQL cannot reorder columns after creation. Every `ALTER TABLE ADD COLUMN` with a FK (common during development) violates the "FKs first" rule automatically, since new columns always append to the end. The standard was unsustainable.

2. **Semantic disconnect:** Grouping all FKs together separates them from the fields they give meaning to. For example, `organization_id` and `org_role` belong together (tenancy context), but the old standard put `organization_id` in the FK group and `org_role` in the required group.

## Decision

Replace the rigid group order with semantic grouping:

```
PK > Identity > Relationships + context > Status > Optional > Lifecycle > Audit (always last)
```

Key changes:

- FKs are NOT a separate group; they go with their semantic context
- "Audit fields always last" remains the only rigid rule
- ALTER TABLE append behavior is documented as expected (not a violation)

## Consequences

- **Positive:** Column order reads like a description of the entity (who it is, what it belongs to, its state, optional details, lifecycle, then bookkeeping)
- **Positive:** No more "violations" from ALTER TABLE ADD COLUMN during development
- **Positive:** FKs next to related fields makes queries and reviews easier to reason about
- **Negative:** Existing tables in production cannot be reordered (accepted; cosmetic only)
- **Migration:** `profiles` table recreated via DROP+CREATE (no production data). Standard updated in `agent-os/standards/database/column-ordering.md`.
