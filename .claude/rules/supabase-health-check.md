---
paths:
  - "supabase/migrations/**"
  - "supabase/functions/**"
---

# Supabase Health Check

Runbook for post-migration/function/RLS health checks. Full SOP: `docs/operations-sop/smoke-test-post-deploy.md`. Supabase patterns: the `project-standards` skill (`supabase-rpc-rls`).

**Run health check proactively** after every migration, Edge Function change, or RLS policy change — don't just suggest it.
