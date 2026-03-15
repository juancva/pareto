---
TITLE: Supabase Foundation
AI_CONTEXT: Load when working on database schema, migrations, RLS policies, trigger functions, or Supabase configuration. Complete reference for all DB setup shipped in P0.
DEPENDENCIES:
  - ../architecture/technical-inventory/db-functions.md
  - ../architecture/technical-inventory/triggers.md
  - ../product/roadmap-ideas.md
TECH: [supabase, database]
---

# Supabase Foundation

Reference for all database infrastructure shipped in P0. Covers extensions, tables, triggers, RPCs, RLS, logging, and environment setup.

**Migration files:** `supabase/migrations/2026031503*`

---

## 1. Extensions

| Extension | Purpose | Status | Notes |
|-----------|---------|--------|-------|
| `moddatetime` | Auto-update `updated_at` via trigger | Shipped | Schema: `extensions` |
| `pg_trgm` | Trigram similarity for fast ILIKE and fuzzy search | Shipped | Schema: `extensions` |
| `pg_stat_statements` | Query performance monitoring | Shipped | Default schema |
| `index_advisor` + `hypopg` | Index recommendations | Shipped (hosted only) | Guarded: local Docker doesn't have these — wrapped in `DO $$ BEGIN ... EXCEPTION WHEN OTHERS THEN` to skip silently on local |

**Guarded extension pattern** — use this for any extension unavailable in Docker:

```sql
DO $$ BEGIN
  CREATE EXTENSION IF NOT EXISTS hypopg;
  CREATE EXTENSION IF NOT EXISTS index_advisor;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'index_advisor/hypopg not available (local dev) — skipping';
END $$;
```

---

## 2. Core Tables

| Table | Purpose | Phase | Status |
|-------|---------|-------|--------|
| `tenants` | Top-level organizational unit for multi-tenancy | P0 | Shipped |
| `profiles` | Extends `auth.users` with app-specific data | P0 | Shipped |
| `roles` | Predefined role definitions scoped to a tenant (`admin`, `member`, `viewer`) | P0 | Shipped |
| `user_roles` | Junction table assigning roles to users within a tenant | P0 | Shipped |
| `app_settings` | Key-value config store, global (`tenant_id IS NULL`) or per-tenant | P0 | Shipped |
| `system_logs` | Structured server-side debug/error logs. Append-only. | P0 | Shipped |
| `system_events` | Immutable event log: who did what, when, to what entity | P1 | Pending |
| `audit_log` | Compliance-grade change log: old/new row data per mutation | P1 | Pending |
| `notifications` | In-app notification records with read status | P1 | Pending |

All P0 tables follow the standard audit field pattern:

```sql
created_at timestamptz NOT NULL DEFAULT now(),
created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
updated_at timestamptz NOT NULL DEFAULT now(),
updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
deleted_at timestamptz,
deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL
```

`system_logs` is an exception: it is machine-generated and append-only, so it has only `created_at` (no `updated_at`, no `created_by`).

---

## 3. Trigger Functions

### Shipped (P0)

| Function | Event | Tables | Notes |
|----------|-------|--------|-------|
| `set_updated_at()` | BEFORE UPDATE | All 5 core tables | Sets `updated_at = now()` |
| `set_audit_user()` | BEFORE INSERT OR UPDATE | All 5 core tables | Populates `created_by`/`updated_by` from `auth.uid()` |
| `auto_create_profile()` | AFTER INSERT on `auth.users` | Creates row in `profiles` | SECURITY DEFINER — see decision below. Strips `+tag` from email when deriving default `display_name` using `split_part(split_part(email, '@', 1), '+', 1)` |
| `protect_profile_fields()` | BEFORE UPDATE on `profiles` | `profiles` | Prevents users from modifying `tenant_id`, `is_active`, or `onboarding_completed_at` via direct PostgREST UPDATE. `service_role` is exempt for admin operations. |

**Why `auto_create_profile` is SECURITY DEFINER:** During the Supabase signup flow, `auth.uid()` may not be available in the trigger context. The function sets `created_by` and `updated_by` explicitly to `NEW.id` (the new user's ID) rather than relying on `auth.uid()`.

**Why `set_audit_user` uses COALESCE:** `COALESCE(NEW.created_by, auth.uid())` allows SECURITY DEFINER functions (like `auto_create_profile`) to pre-populate `created_by` before the trigger fires. Without COALESCE, the trigger would always overwrite the explicitly set value with the result of `auth.uid()` — which may be NULL in system contexts.

### Pending (P1)

| Function | Event | Tables | Notes |
|----------|-------|--------|-------|
| `audit_change()` | AFTER INSERT/UPDATE/DELETE | Any table needing compliance audit | Generic trigger capturing old/new JSON |

---

## 4. RPC Functions

All functions use `SET search_path = pg_temp, pg_catalog, public` to prevent search_path injection. See `docs/architecture/technical-inventory/db-functions.md` for full signatures.

### Shipped (P0)

| Function | Type | Auth | Purpose |
|----------|------|------|---------|
| `get_my_profile()` | STABLE | INVOKER | Returns current user profile + roles; raises `28000` if unauthenticated |
| `update_my_profile(display_name, avatar_url, clear_display_name, clear_avatar_url)` | VOLATILE | INVOKER | Updates own profile; `p_clear_*=true` sets field to NULL; validates URL (https://) + lengths |
| `get_app_settings()` | STABLE | INVOKER | Returns global + current-tenant settings |
| `upsert_app_setting(key, value)` | VOLATILE | INVOKER | Inserts or updates a tenant-scoped setting; validates key format; admin-only via RLS |
| `get_tenant_members(page, search)` | STABLE | **DEFINER** | Paginated tenant member list with roles; single-query `COUNT(*) OVER()`; escapes ILIKE wildcards; admin-only |
| `assign_role(user_id, role_name)` | VOLATILE | **DEFINER** | Assigns a role; reactivates soft-deleted assignment if found; admin-only |
| `revoke_role(user_id, role_name)` | VOLATILE | **DEFINER** | Soft-deletes a role assignment; admin-only |
| `log_event(level, source, message, context)` | VOLATILE | **DEFINER** | Inserts structured log entry bypassing RLS |

`log_event` is SECURITY DEFINER because `system_logs` has no INSERT policy — all writes must go through this function. It is granted to `authenticated` and `service_role` (anon grant was removed to prevent unauthenticated log injection).

### Pending (P1)

| Function | Purpose |
|----------|---------|
| `track_event(event_type, metadata)` | Inserts into `system_events`, capturing `auth.uid()` as actor |

---

## 5. RLS Architecture

### Helper functions

Both helpers are `STABLE SECURITY DEFINER` with restricted `search_path` for query-planner caching and injection prevention.

| Function | Returns | Purpose |
|----------|---------|---------|
| `get_my_tenant_id()` | `uuid` | Reads `profiles.tenant_id` for the current user — used in every RLS policy |
| `is_admin()` | `boolean` | Checks if current user has `admin` role **in their own tenant** (tenant-scoped join) — used for admin-only policies |

### Tenant isolation pattern

Every SELECT policy on tables with `tenant_id` filters by `get_my_tenant_id()`:

```sql
USING (tenant_id = (SELECT public.get_my_tenant_id()) AND deleted_at IS NULL)
```

### INSERT/UPDATE parity rule

Business logic in an INSERT policy must also appear in the corresponding UPDATE policy. Without this, a user could create a record with restricted values and then UPDATE to bypass the restriction. See CLAUDE.md "RLS INSERT/UPDATE parity" rule.

Example from `roles`:

```sql
CREATE POLICY "roles_insert" ON roles FOR INSERT TO authenticated
  WITH CHECK (tenant_id = (SELECT public.get_my_tenant_id()) AND (SELECT public.is_admin()));

CREATE POLICY "roles_update" ON roles FOR UPDATE TO authenticated
  USING  (tenant_id = (SELECT public.get_my_tenant_id()) AND (SELECT public.is_admin()))
  WITH CHECK (tenant_id = (SELECT public.get_my_tenant_id()) AND (SELECT public.is_admin()));
```

### Soft delete in SELECT policies

All SELECT policies include `AND deleted_at IS NULL`. There are no DELETE policies on `tenants`, `profiles`, `roles`, or `app_settings` — deletion is done by setting `deleted_at` via UPDATE.

`user_roles` is the exception: it has a DELETE policy for role unassignment.

### ADR reference

The multi-tenant-in-P0 decision is documented in `docs/decisions/0003-multi-tenant-in-phase-one.md`.

---

## 6. Logging Architecture

Three-table pattern for different logging concerns:

| Table | Purpose | Retention | Status | Schema notes |
|-------|---------|-----------|--------|--------------|
| `system_logs` | Server-side debugging (errors, warnings, info) | 90 days | Shipped (P0) | `bigint` identity PK, `level` CHECK, `source`, `message`, `context jsonb`, `created_at` |
| `system_events` | Analytics-grade immutable event log | 1 year | Pending (P1) | See schema below |
| `audit_log` | Compliance-grade change log with old/new data | 3 years | Pending (P1) | See schema below |

### P1 pending schemas

**`system_events`:**

```sql
CREATE TABLE public.system_events (
  id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_type text        NOT NULL,
  actor_id   uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata   jsonb       NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Indexes: event_type, actor_id
-- Immutable: no UPDATE/DELETE policies
-- Retention: 1 year (purge via scheduled job)
```

**`audit_log`:**

```sql
CREATE TABLE public.audit_log (
  id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name text        NOT NULL,
  record_id  uuid        NOT NULL,
  action     text        NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  old_data   jsonb,
  new_data   jsonb,
  actor_id   uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Indexes: (table_name, record_id), actor_id
-- Immutable: no UPDATE/DELETE policies
-- Retention: 3 years
```

See `agent-os/standards/database/event-logging.md` for the full standard.

---

## 7. Best Practices

Lessons from production and from this implementation:

**`search_path` on all functions** — always set `SET search_path = pg_temp, pg_catalog, public` on every function. Prevents search_path injection where a malicious user creates a shadowing schema.

**Silent RLS detection** — RLS silently returns 0 rows instead of an error when a policy blocks access. Test by running queries as a non-admin user and verifying the row count, not just the absence of errors.

**DROP policy before DROP function** — if a function is used inside a policy's USING/WITH CHECK clause, you must drop the policy first. Dropping the function while the policy references it will fail.

**SECURITY DEFINER rules:**
- Always set `search_path` explicitly — SECURITY DEFINER functions inherit the caller's schema, making them vulnerable to injection.
- Add an explicit authorization check at the top of the function body (e.g., `IF NOT public.is_admin() THEN RAISE ...`). Don't rely on RLS to enforce auth inside SECURITY DEFINER — it's bypassed.

**Audit field exceptions** — `system_logs` intentionally omits `updated_at`, `updated_by`, `deleted_at`, and `deleted_by`. It is append-only and machine-generated. Document exceptions explicitly to avoid confusion when onboarding.

**Guarded extensions pattern** — wrap any extension unavailable in Docker in a `DO $$ BEGIN ... EXCEPTION WHEN OTHERS THEN RAISE NOTICE` block. Required for `index_advisor` and `hypopg`.

**DROP before CREATE OR REPLACE when return type changes** — `CREATE OR REPLACE FUNCTION` cannot change a function's return type. If a return type changes, drop the function first (and any dependent policies).

---

## 8. Setup Checklist

Steps to get a project forked from this blueprint running end-to-end:

1. Fork or clone the repo
2. Install dependencies: `pnpm install`
3. Link or start Supabase:
   - Local: `pnpm supabase:start` (Docker required)
   - Hosted: `supabase link --project-ref <ref>`
4. Copy `.env.example` to `.env.local` and fill in values from `supabase status`
5. Reset DB with migrations + seed: `pnpm supabase:reset`
6. Create test users via Supabase Studio (http://127.0.0.1:54323) or seed script
7. Generate TypeScript types: `pnpm supabase gen types typescript --local > types/supabase.ts`
8. Configure auth URLs in Supabase dashboard: Site URL + Redirect URLs for your env
9. Configure PostHog: add `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` to `.env.local`
10. Start dev server: `pnpm dev`

---

## 9. Environment Strategy

| Environment | Supabase | Purpose | Reset safe? |
|-------------|----------|---------|-------------|
| Local | Docker (`supabase start`) | Development, migration authoring, local testing | Yes — `supabase db reset` destroys and recreates |
| Preview | Hosted (staging project) | Integration testing, client demos, CI branch deploys | Caution — real hosted instance, coordinate with team |
| Production | Hosted (prod project) | Live traffic | Never reset — run additive migrations only |

**Local workflow:** Author migrations as `.sql` files in `supabase/migrations/`. Run `supabase db reset` to apply from scratch. Studio at http://127.0.0.1:54323, Inbucket (email) at http://127.0.0.1:54324.

**Squash-to-main workflow:** Before merging `dev` → `main`, run `supabase migration squash` to consolidate migrations, then `supabase db reset` to verify clean state. See `scripts/squash-to-main.sh` and `docs/decisions/0009-supabase-local-branch-strategy-squash.md`.
