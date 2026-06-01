# Event & Audit Logging

Three tables for three purposes: analytics, security, debugging.

## Tables

```sql
-- 1. Business Events (analytics, metrics)
CREATE TABLE events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_type  text NOT NULL,        -- 'purchase', 'search', 'signup'
  actor_id    uuid REFERENCES auth.users(id),
  metadata    jsonb DEFAULT '{}',   -- flexible payload
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- 2. Audit Log (who did what, compliance)
CREATE TABLE audit_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name  text NOT NULL,
  record_id   uuid NOT NULL,
  action      text NOT NULL,         -- 'INSERT', 'UPDATE', 'DELETE'
  old_data    jsonb,
  new_data    jsonb,
  actor_id    uuid REFERENCES auth.users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- 3. System Logs (debugging, AI-assisted troubleshooting)
CREATE TABLE system_logs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  level       text NOT NULL,         -- 'error', 'warn', 'info', 'debug'
  source      text NOT NULL,         -- 'edge-function', 'rpc', 'trigger'
  message     text NOT NULL,
  context     jsonb DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

## When to Log

| Table | Trigger | Who decides |
|-------|---------|-------------|
| `events` | User actions with business value | Ask user during feature creation |
| `audit_log` | Data mutations on sensitive tables | AI agent when relevant |
| `system_logs` | Errors, edge function failures | Automatic in error handlers |

## Rules

- Events: ask the user "should we track this?" during feature development
- Audit: populate automatically via DB triggers on critical tables
- System logs: queryable via MCP or Supabase dashboard for debugging
- Partition `events` and `audit_log` by month for performance
- Retention windows + automated purge: see **ADR-0122** (`docs/decisions/0122-log-retention-and-purge.md`). Per-table: `system_logs`/`integration_logs` 90d, `analytics_events`/`email_logs`/`email_events` 180d, `audit_logs` + `user_consents` KEEP-forever. Purge runs via `purge_*` SECURITY DEFINER fns + pg_cron; the `enforce_append_only` bypass is whitelisted to the 5 purgeable tables only (KEEP tables are never deletable, even under the purge GUC).

## Coordination with observability layer

DB logging (these tables) and PostHog (`lib/observability/`) serve different purposes:
- DB tables: owned data, SQL-queryable, compliance-grade, no vendor lock-in
- PostHog: session replay, funnels, retention, real-time alerts, client-side tracking

DB logging is the always-on baseline. PostHog is a complement. See `global/observability-developer-workflow` for the full coordination rules and CLAUDE.md `## Logging Strategy` for project-specific enforcement levels.
