# Column Type Decisions

Timestamps over booleans. TEXT + CHECK over ENUMs.
These choices prevent migration headaches and improve auditability.

## Timestamps Over Booleans

```sql
-- BAD: boolean tells you nothing about when or who
is_active       boolean DEFAULT true
is_verified     boolean DEFAULT false

-- GOOD: timestamp is auditable and queryable
deactivated_at  timestamptz DEFAULT NULL  -- NULL = active
verified_at     timestamptz DEFAULT NULL  -- NULL = not verified

-- Computed boolean in queries:
SELECT *, (deactivated_at IS NULL) AS is_active FROM resources;
```

Why: A boolean says "yes/no". A timestamp says "yes/no + when + by whom (with audit fields)".

## TEXT + CHECK Over ENUMs

```sql
-- BAD: PostgreSQL ENUM — requires migration to add values
CREATE TYPE user_role AS ENUM ('user', 'admin');
-- Adding 'seller' later requires: ALTER TYPE ... ADD VALUE (irreversible)

-- GOOD: TEXT + CHECK — add values with a simple UPDATE
CREATE TABLE profiles (
  role TEXT NOT NULL DEFAULT 'user'
    CHECK (role IN ('user', 'admin', 'seller'))
);
-- Adding a new role: ALTER TABLE ... DROP CONSTRAINT, ADD CONSTRAINT
```

Why: ENUMs are permanent — you can't remove values, and adding requires a migration.
TEXT + CHECK is portable, inspectable, and changeable.

The `CHECK` IS the closed vocabulary: a lifecycle status column must never be unconstrained free text (spelling drift silently breaks searches and conditions). `TEXT + CHECK` and Postgres `ENUM` both satisfy "closed vocabulary"; we pick `TEXT + CHECK` for migration flexibility.

## Status Transitions (one owner per change)

The column type controls the *allowed values*. It does NOT control *how a row moves between them*. Scattered `UPDATE ... SET status = 'paid'` from many call sites is the failure mode: when the transition rule changes, you hunt every writer.

```sql
-- BAD: any caller can jump a row to any status, no guard
UPDATE invoices SET status = 'paid' WHERE id = $1;

-- GOOD: transitions guarded in one place. The WHERE enforces allowed-from.
UPDATE invoices SET status = 'paid', paid_at = now()
WHERE id = $1 AND status IN ('sent', 'overdue');
-- 0 rows affected => illegal transition, caller handles it
```

Rules:
- Route lifecycle transitions through ONE owning function/RPC per business action (`finalize_invoice`, `mark_invoice_paid`), not inline `status =` writes scattered across endpoints.
- Encode allowed-from in the `WHERE` (or a `validate_{constraint}` trigger — see `database/trigger-naming` `validate_status_transition`). An illegal transition affects 0 rows; never silently allow it.
- This is the SQL form of the cross-stack principle "status is a rule the rest of the app reads; one writer owns each transition" (Convex: a single mutation per transition; TS: a `NEXT: Record<Status, Status[]>` table).

## Monetary Columns

```sql
-- BAD: floating point causes rounding errors (0.1 + 0.2 ≠ 0.3)
price     FLOAT NOT NULL
balance   DOUBLE PRECISION

-- GOOD: integer cents (preferred for Stripe/payments)
price_cents    INTEGER NOT NULL DEFAULT 0
balance_cents  BIGINT NOT NULL DEFAULT 0

-- GOOD: DECIMAL for display-ready amounts (accounting, invoices)
price     DECIMAL(12,2) NOT NULL DEFAULT 0
balance   DECIMAL(15,2) NOT NULL DEFAULT 0
```

Why: FLOAT/DOUBLE are approximations — $10.00 + $0.10 might equal $10.099999999. For money, use integer cents (simplest, Stripe-native) or DECIMAL (when you need fractional display). Never overwrite financial records — append corrections with reference to the original.

## Computed Fields (default: compute on read)

A value you can derive (total, count, full_name, is_overdue) defaults to computed at read time, NOT stored. A stored copy is a sync liability: every writer must remember to update it, and a missed update is a silent wrong number.

```sql
-- DEFAULT: derive on read (no sync burden)
SELECT *, (deactivated_at IS NULL) AS is_active,
          (due_on < current_date AND paid_at IS NULL) AS is_overdue
FROM invoices;
```

Store a computed value ONLY when ALL hold:
1. The read is proven hot (measured, not assumed) and recomputing is too slow.
2. ONE owning trigger/function maintains it (single writer, like status transitions above).
3. A backfill migration populates existing rows.
4. The stale-data risk is documented (what breaks if it drifts).

If you cannot name the owning trigger and the backfill, do not store it. (Generated columns `GENERATED ALWAYS AS ... STORED` are the safe middle ground when the formula is pure and single-table.)

## Rules

- Primary keys: `uuid` by default, `bigint IDENTITY` only for internal append-only tables. See `database/primary-key-strategy` for criteria.
- State columns: use `timestamptz` (nullable), not `boolean`
- Enum-like columns: use `TEXT` + `CHECK` constraint
- Exception: true/false flags with no temporal meaning (e.g., `is_test`) can be boolean
- Money columns: `INTEGER` (cents) or `DECIMAL`, never `FLOAT`/`DOUBLE PRECISION`
- Financial records are append-only — never UPDATE amounts, INSERT corrections referencing original
