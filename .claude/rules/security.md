---
paths:
  - "src/**/*.ts"
  - "src/**/*.tsx"
  - "supabase/functions/**/*"
---

# Security Standards

## CRITICAL: Never Trust the Frontend
Server-side validation is MANDATORY. Never trust client-provided data.
- UI gating is UX only
- Real security happens at: RPC functions, Edge Functions, RLS policies
- See project security docs for payment security checklists

## Auth Deadlocks (CRITICAL)
Async listener deadlock prevention is critical. Incorrect implementation causes infinite loops.
- See project auth-patterns docs for safe patterns

## RLS Policies (MANDATORY)
- All Supabase queries must respect Row Level Security
- Policies must cover ALL operations: SELECT, INSERT, UPDATE, DELETE
- When adding business logic to INSERT policy, also add to UPDATE (escalation attack prevention)

## Database Tables (MANDATORY)
All tables require:
- Soft deletion: `deleted_at`, `deleted_by`
- Audit fields: `created_at`, `created_by`, `updated_at`, `updated_by`
- **Default:** Use UPDATE to set `deleted_at` instead of DELETE
- **If uncertain about hard delete:** Ask user first

## Stripe Integration (CRITICAL - MAXIMUM PRIORITY)
Stripe = REAL MONEY. See project Stripe rules for mandatory test requirements.
