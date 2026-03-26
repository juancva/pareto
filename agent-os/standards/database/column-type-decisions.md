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

## Rules

- Primary keys: `uuid` by default, `bigint IDENTITY` only for internal append-only tables. See `database/primary-key-strategy` for criteria.
- State columns: use `timestamptz` (nullable), not `boolean`
- Enum-like columns: use `TEXT` + `CHECK` constraint
- Exception: true/false flags with no temporal meaning (e.g., `is_test`) can be boolean
- Money columns: `INTEGER` (cents) or `DECIMAL`, never `FLOAT`/`DOUBLE PRECISION`
- Financial records are append-only — never UPDATE amounts, INSERT corrections referencing original
