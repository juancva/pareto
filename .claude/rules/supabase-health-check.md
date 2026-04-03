---
paths:
  - "supabase/migrations/**"
  - "supabase/functions/**"
---

# Supabase Health Check — Proactive Auto-Run

After creating or modifying Supabase database schema, **run the health check proactively** — don't just suggest it.

## Trigger

You just created or modified files that are one of:

- SQL migration files (`supabase/migrations/**`)
- Edge Functions (`supabase/functions/**`)
- Database functions, triggers, or RLS policies (via any tool)

## Action

### Step 0: Apply migrations (MANDATORY)

Before any health check, ensure the local DB has the latest migrations applied:

```bash
supabase db reset --local
```

This prevents the recurring bug where a migration is created but never applied, causing PGRST202 errors ("function not found in schema cache") when the frontend calls the updated RPC signature.

### Step 1: Health checks

**Run these commands directly** (once per task, after all DB changes are done):

```bash
supabase db lint --local --level warning
supabase inspect db index-stats --local
supabase inspect db bloat --local
supabase inspect db db-stats --local
supabase inspect db table-stats --local
supabase inspect db vacuum-stats --local
```

Also check tables without RLS via Docker psql:

```bash
docker exec <supabase_db_container> psql -U postgres -d postgres -c "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = false ORDER BY tablename;"
```

**Parse results and report** using the severity format from `/supabase:check-health` skill (Critical / Should-Fix / Nice-to-Have). Only report findings — if everything is clean, say "DB health check: all clear."

If Supabase Docker is not running, fall back to suggesting: "Run `/supabase:check-health` when Docker is available."

## Skip when

- Seed file changes only (`supabase/seed.sql`)
- Type generation (`supabase gen types`)
- Documentation-only changes
- Health check already ran in the current task

## Frequency

Once per task. If multiple migrations are created in one task, run at the end after all are done.
