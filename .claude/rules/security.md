---
paths:
  - "apps/web/**/*.ts"
  - "apps/web/**/*.tsx"
  - "supabase/functions/**/*"
---

# Security Standards

Security principles and RLS patterns. Full HOW: the `standards` skill (`security-principles`) + the `project-standards` skill (`supabase-rpc-rls`).

**NEVER trust the frontend** — all validation is server-side (RPC functions, Edge Functions, RLS policies). UI gating is UX only.

**RLS INSERT/UPDATE parity is mandatory** — adding business logic to INSERT must also be added to UPDATE (escalation attack prevention).
