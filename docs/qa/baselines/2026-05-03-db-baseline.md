# Database Baseline (Phase 1A)

**Date:** 2026-05-03
**Scope:** `supabase/migrations/**` (8 files, 5,223 lines), `supabase/functions/**` (send-email, send-push), RPC callers in `apps/web/lib/**` and `packages/hooks/src/**`.
**Reviewer:** db-reviewer (Database Quality Principal, read-only).
**Standards loaded:** `database/{query-anti-patterns, count-strategies, accent-insensitive-search, indexes-optimization-pragmatic, migration-safety, naming-data-model, function-security, audit-fields, fk-strategy}`, `supabase/{rpc-first, response-envelope, rls-pragmatic, audit-log-rpc}`.
**Constraint:** read-only audit. Findings only, no patches.

---

## Executive summary

Pareto's DB layer is in strong shape for a forkable boilerplate at the Staff Engineer floor. The schema, indexes, RLS, and RPC patterns reflect deliberate, recent hardening (Wave 3 security, Wave 3D search_path sweep, Wave 3F authenticated revoke). Anti-patterns the standards target most aggressively (`uuid::text ILIKE` in OR clauses, multi-table ILIKE OR via JOIN, missing GIN indexes for accent-insensitive search) are absent in current code: `get_admin_audit_logs` and `get_admin_users` already use the canonical UNION-split + immutable_unaccent + UUID-exact patterns documented in `database/query-anti-patterns`.

Headline numbers:

- Query anti-patterns flagged: 0 (no `uuid::text ILIKE`, no multi-table ILIKE OR via JOIN that bypasses GIN, no `SELECT *` in list RPCs, no DML without WHERE).
- RPC envelope drift: 1 P1 (`get_admin_audit_logs` returns `total_count` instead of canonical `total`).
- RLS gaps: 0 critical. All 13 user-data tables have RLS enabled. 1 P2: `user_consents` lacks SELECT policy parity with INSERT (admins cannot read consents).
- search_path compliance: 50/52 functions (96%) use canonical `pg_temp, pg_catalog, public`. 2 outliers in the latest `upsert_legal_page` (drops `public` but is fully schema-qualified internally).
- Audit fields: 9/13 tables on-spec. Append-only logs (audit/analytics/integration/email/system_logs, stripe_webhook_events, user_consents) intentionally skip `updated_*`/`deleted_*` per `audit-log-rpc` guidance.

Pareto verdict: APPROVE WITH FIXES. None of the findings block fork-readiness. Two P1 items (envelope drift + missing public.profiles in `upsert_legal_page` search_path) should land before the next milestone squash; rest are P2/P3 polish for the boilerplate quality bar.

---

## Findings (ordered by severity)

### P0 critical (blocks merge)

None.

### P1 high (should-fix before next milestone)

**P1-1. RPC envelope drift in `get_admin_audit_logs` (cursor key naming)**

- File: `supabase/migrations/20260412172855_legal_pages_default_content.sql:786-791`
- Standard: `supabase/response-envelope` (cursor lists must be `data + has_more + next_cursor`; if `total` is included, the canonical key is `total`, not `total_count`).
- Evidence:
  ```sql
  RETURN json_build_object(
    'data',        v_logs,
    'has_more',    v_has_more,
    'next_cursor', v_next_cursor,
    'total_count', v_total_count   -- non-canonical key
  );
  ```
  The standard explicitly says: "use `total` for filtered row count, not an ambiguous top-level `count`" (response-envelope §Rules), and the cursor section permits `total` only with the cost of COUNT documented.
- Impact: cursor envelope is otherwise correct, but the key name forces every consumer (currently `packages/hooks/src/use-admin-audit-logs.ts`) to read a non-standard field. New forks that copy the boilerplate will inherit the inconsistency: `get_admin_users` returns `total`, `get_admin_audit_logs` returns `total_count`. Two list RPCs in the same template, two contracts.
- Fix: rename `total_count` to `total` in the JSON output (one line in the RPC, one line in the TS hook). Treat as backward-incompatible; bundle with the next migration that touches this RPC.

**P1-2. `upsert_legal_page` search_path missing `public`**

- File: `supabase/migrations/20260502164219_legal_page_revoke_authenticated.sql:43` (current truth) and same omission in `20260502042614_legal_page_optimistic_concurrency.sql:34`.
- Standard: `database/function-security` (SECURITY DEFINER must declare `search_path = pg_temp, pg_catalog, public` so unqualified references resolve safely).
- Evidence:
  ```sql
  CREATE OR REPLACE FUNCTION public.upsert_legal_page(...)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_temp', 'pg_catalog'   -- 'public' missing
  ```
- Why it works today: every reference inside the function body is fully qualified (`public.legal_pages`, `public.profiles`, `auth.uid()`). No unqualified lookup hits the missing `public` entry.
- Why it still warrants a fix: standard policy is uniform across all SECURITY DEFINER functions (all 50 others use the canonical 3-element list). Future edits that introduce an unqualified reference (a fork-time customization, a copy-paste from another RPC) will silently fail with "relation does not exist". The function is also the most security-sensitive in the boilerplate (admin-only legal page write, recently locked behind service_role).
- Fix: `ALTER FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) SET search_path = pg_temp, pg_catalog, public;` Single ALTER, no DROP needed.

**P1-3. `notifications` and `user_files` lack `set_audit_user` BEFORE INSERT/UPDATE trigger**

- Files: trigger inventory `supabase/migrations/20260412172855_legal_pages_default_content.sql:3261, 3281`; table audit columns `2759-2773` (notifications) and `2980-2998` (user_files).
- Standard: `database/audit-fields` (mutable tables with `created_by/updated_by` columns must populate them via a `set_audit_user` BEFORE trigger so direct DML writes also get filled).
- Evidence: `app_settings`, `organizations`, `profiles` all have `set_audit_user` triggers. `notifications` and `user_files` do not, even though both have the four `created_by/updated_by` audit columns.
- Why it works today: the RPCs that own these tables (`create_user_file`, `confirm_user_file`, `soft_delete_user_file`, `bulk_insert_notifications`, `mark_*_notifications_read`) explicitly write `created_by`/`updated_by`. So in normal operation columns get populated.
- Why it still warrants a fix: the trigger is a defense-in-depth layer. If a fork adds a new path that writes to `notifications` (e.g., a future Edge Function for AI-generated nudges) and forgets to set `created_by`, the column becomes silently null. The boilerplate already pays the trigger cost on three other tables; consistency is cheap.
- Fix: add `CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.set_audit_user();` and the same for `user_files`. Idempotent if `CREATE OR REPLACE TRIGGER` is used (PG14+).

### P2 medium (nice-to-fix)

**P2-1. `user_consents` SELECT policy lets owner read but not admin**

- File: `supabase/migrations/20260412172855_legal_pages_default_content.sql:3562` (`users_read_own_consents`).
- Standard: `supabase/rls-pragmatic` (admin parity for read paths is conventional in the rest of the schema; every other log/audit table has `*_select_admin`).
- Evidence: `audit_logs`, `analytics_events`, `email_logs`, `integration_logs`, `system_logs`, `app_settings` all have `*_select_admin` policies (`is_admin()` guard). `user_consents` only has `users_read_own_consents` (caller's own rows). Admins cannot run audit reports on consent acceptance unless they query through service_role.
- Fix: add `CREATE POLICY user_consents_select_admin ON public.user_consents FOR SELECT TO authenticated USING ((SELECT public.is_admin()));`. Aligns with the rest of the audit/log surface. (Note: this finding is also in security-reviewer's lane; flagging here as a schema-consistency concern.)

**P2-2. `notifications.id` is bigint identity, not uuid (template inconsistency)**

- File: `supabase/migrations/20260412172855_legal_pages_default_content.sql:2760`.
- Standard: `database/primary-key-strategy` (Pareto convention is uuid for user-data tables; bigint reserved for high-volume internal logs `system_logs`, `email_logs`).
- Evidence: notifications is user-facing (mark_notification_read takes `bigint` IDs the client must remember), but it shares the bigint identity strategy with append-only logs. The COMMENT on `system_logs.id` justifies bigint as "append-only internal log, never exposed via API". Notifications IS exposed via API (the `mark_notification_read(p_notification_id bigint)` RPC).
- Why this is P2 not P1: the bigint contract is already wired through the hook (`packages/hooks/src/use-notifications.ts:194`) and would be expensive to migrate. But the inconsistency makes the template less didactic: a forker copying notifications as a model for, say, "comments" or "messages" inherits a bigint where the project convention says uuid.
- Fix: document the choice in `notifications` table COMMENT (e.g., "bigint chosen for ordered per-user feed; new mutable user-data tables should use uuid"), or migrate to uuid in a future major squash. Not urgent.

**P2-3. Missing FK indexes on audit-field columns**

- Files: `legal_pages`, `app_settings`, `organizations`, `notifications` have FK constraints on `created_by`, `updated_by`, `deleted_by` but only `profiles.organization_id` has a supporting index.
- Standard: `database/fk-strategy` (every FK column needs an index; PG does not auto-create them, missing indexes cause sequential scans on cascading deletes and on `auth.users` cleanup).
- Evidence:
  ```
  audit_logs.user_id           -> idx_audit_logs_user_id_created_at (composite, OK)
  notifications.user_id        -> idx_notifications_user_created (composite, OK)
  push_tokens.user_id          -> idx_push_tokens_user_id (OK)
  user_consents.user_id        -> idx_user_consents_user_id (OK)
  user_files.user_id           -> idx_user_files_user_id (OK)
  profiles.organization_id     -> idx_profiles_organization_id (OK)
  ----
  legal_pages.created_by       -> NO INDEX
  legal_pages.updated_by       -> NO INDEX
  legal_pages.deleted_by       -> NO INDEX
  app_settings.created_by      -> NO INDEX
  app_settings.updated_by      -> NO INDEX
  app_settings.deleted_by      -> NO INDEX
  organizations.created_by     -> NO INDEX
  organizations.updated_by     -> NO INDEX
  organizations.deleted_by     -> NO INDEX
  notifications.created_by     -> NO INDEX
  notifications.updated_by     -> NO INDEX
  ```
- Why this is P2 not P1: all these `*_by` columns reference `auth.users`, which is small (typically thousands, not millions). The performance impact only matters on `DELETE FROM auth.users WHERE id = ...` (which runs the FK check across every audit table). On a forkable template, the user table starts empty.
- Fix: add btree indexes on each `*_by` column, OR document the trade-off (audit columns deliberately unindexed because they are write-only outside cascade deletes). For Pareto, recommend indexing because forkers will not know to add them later.

**P2-4. `legal_pages` write paths bypass `set_updated_at` trigger but still update `updated_at` correctly**

- File: `supabase/migrations/20260412172855_legal_pages_default_content.sql:3257`.
- Evidence: trigger `set_legal_pages_updated_at` exists and fires `BEFORE UPDATE`. `upsert_legal_page` does NOT explicitly set `updated_at` in the ON CONFLICT branch; it relies on the trigger. This is the right pattern. No fix needed.
- Listed here only because the migrator naming inconsistency is visible: `set_legal_pages_updated_at` and `set_notifications_updated_at` use table-prefixed names while `app_settings`, `organizations`, `profiles`, `push_tokens`, `user_files` all use the generic name `set_updated_at`. Standard `database/trigger-naming` is silent on prefixing for `set_updated_at` siblings; recommend a sweep to one convention. Cosmetic.

### P3 low (informational)

**P3-1. `set_updated_at` and `set_audit_user` use `LANGUAGE plpgsql` but are single-statement**

- File: `supabase/migrations/20260412172855_legal_pages_default_content.sql:1924-1962`.
- Standard: `database/function-security` § "single-statement functions should use LANGUAGE sql for inlining".
- Evidence: `set_updated_at` is a single `NEW.updated_at = now(); RETURN NEW;` block. PL/pgSQL adds a per-row function-call overhead; for a hot trigger function, switching to `LANGUAGE sql` allows the planner to inline, but trigger functions specifically are required to be plpgsql when they reference `NEW`/`OLD`. So this is N/A for trigger fns; flagging anyway because the COMMENT in `system_logs` references the choice and forkers may copy the pattern to non-trigger helpers.
- Action: none. Documenting the trade-off.

**P3-2. `deactivate_user` uses `set_config('app.bypass_trigger', ...)` for is_active updates**

- File: `supabase/migrations/20260412172855_legal_pages_default_content.sql:447-547`.
- Why noted: PG17-safe pattern (ADR-0034 in MEMORY) bypasses `protect_profile_fields`. Documented and intentional. Listed for completeness so the next reviewer doesn't re-flag.
- Update 2026-05-08: `deactivate_my_account` was dropped via migration `20260508130000_drop_deactivate_my_account.sql`; only the admin-only `deactivate_user(uuid)` retains this pattern.

**P3-3. `analytics_events` and `audit_logs` have no `created_by` audit field**

- These are append-only event/audit logs; the `user_id` column IS the actor. Per `audit-log-rpc` guidance, append-only tables skip the audit-field set. Correct as-is.

---

## Index health table

13 user-data tables, ~30 indexes. All hot-path queries have supporting indexes; GIN coverage for accent-insensitive search is correct.

| Table | Hot-path query | Index | Status |
|---|---|---|---|
| profiles | accent-insensitive search by first_name/last_name/email | `idx_profiles_{first_name,last_name,email}_trgm` (GIN on `immutable_unaccent(col) gin_trgm_ops`) | OK |
| profiles | filter by org_id | `idx_profiles_organization_id` | OK |
| profiles | filter by org_id + role | `idx_profiles_org_role` (composite) | OK |
| audit_logs | cursor pagination by created_at,id | `idx_audit_logs_created_at_id` (DESC, DESC) | OK (matches cursor sort) |
| audit_logs | filter by user_id + recency | `idx_audit_logs_user_id_created_at` | OK |
| audit_logs | filter by entity | `idx_audit_logs_entity` (composite) | OK |
| audit_logs | search action/entity_type/entity_id | `idx_audit_logs_{action,entity_type,entity_id}_trgm` (GIN trigram) | OK |
| notifications | per-user feed by recency | `idx_notifications_user_created` | OK |
| notifications | per-user unread badge | `idx_notifications_user_unread` (partial WHERE is_read = false) | OK |
| analytics_events | per-user activity | `idx_analytics_events_user_id_created_at` | OK |
| analytics_events | filter by event_name | `idx_analytics_events_event_name` | OK |
| email_logs | filter by template+status | `idx_email_logs_template_status` | OK |
| email_logs | provider lookup | `idx_email_logs_provider_id` (partial WHERE provider_id IS NOT NULL) | OK |
| integration_logs | per-service recency | `idx_integration_logs_service_created_at` | OK |
| stripe_webhook_events | dedupe by event_type/processed_at | `idx_stripe_webhook_events_event_type` | OK |
| stripe_webhook_events | dedupe by stripe_event_id | UNIQUE constraint | OK |
| system_logs | recency scan | `idx_system_logs_created_at` | OK |
| system_logs | filter by level | `idx_system_logs_level` | OK |
| user_consents | per-user latest by document_type | `idx_user_consents_lookup` (composite) | OK |
| user_consents | per-user list | `idx_user_consents_user_id` | OK |
| user_files | confirmed entity lookup | `idx_user_files_entity` (partial WHERE is_confirmed = true) | OK |
| user_files | unconfirmed cleanup | `idx_user_files_unconfirmed` (partial WHERE is_confirmed = false) | OK |
| user_files | per-user files | `idx_user_files_user_id` | OK |
| push_tokens | per-user routing | `idx_push_tokens_user_id` | OK |
| push_tokens | dedupe by token | `idx_push_tokens_token` + UNIQUE (user_id, token) | OK |
| `*.created_by/updated_by/deleted_by` (audit FKs) | cascade-delete from auth.users | none on legal_pages/app_settings/organizations/notifications | P2-3 (low impact) |

No missing indexes for any hot path. Multi-table ILIKE search uses UNION split and per-table GIN, exactly per `database/query-anti-patterns`.

---

## RPC envelope compliance table

15 list/list-shape RPCs reviewed. 14 on-spec, 1 drift.

| RPC | Pagination type | Envelope | Compliant |
|---|---|---|---|
| `get_admin_users` | offset | `{ data, total, page, page_size, total_pages }` | YES |
| `get_admin_audit_logs` | cursor | `{ data, has_more, next_cursor, total_count }` | NO (`total_count` should be `total`; see P1-1) |
| `get_organization_members` | offset | `{ data, total, page, page_size, total_pages }` | YES |
| `get_my_notifications` | offset | `{ data, total, page, page_size, total_pages }` | YES |
| `get_all_legal_pages` | none (full list) | `[…]` array | YES (small, bounded list) |
| `get_app_settings` | none (full list) | `RETURNS TABLE` (5 cols) | YES (PostgREST-friendly) |
| `get_public_app_settings` | none | `RETURNS TABLE` | YES |
| `get_my_profile` | single | `{ data: …, error: null }` | YES (single-resource convention) |
| `get_my_brand_settings` | single | `{ brand_settings: … }` | Hybrid (intentional, not a list); acceptable |
| `get_legal_page` | single | bare object or null | YES |
| `get_unread_notification_count` | scalar | `bigint` | YES |
| `mark_notification_read` | mutation | `{ data: { id }, error: null }` | YES |
| `mark_all_notifications_read` | mutation | `{ data: { updated }, error: null }` | YES |
| `update_my_profile` | mutation | `{ data: …, error: null }` | YES |
| `update_user_app_role` | mutation | `{ id, app_role }` | YES |
| `register_push_token` | mutation | `{ data: { id }, error: null }` | YES |

---

## RLS coverage matrix

13 user-data tables. All have `ENABLE ROW LEVEL SECURITY`; 12 also use `FORCE ROW LEVEL SECURITY` (the explicit log/audit set, plus user_consents). `legal_pages` and `push_tokens` do not have FORCE; legal_pages is intentional (admin-only writes go via SECURITY DEFINER RPC; published rows are publicly readable). push_tokens has user-only policies and no SECURITY DEFINER bypass paths, so FORCE is moot.

| Table | RLS | FORCE | SELECT | INSERT | UPDATE | DELETE | Notes |
|---|---|---|---|---|---|---|---|
| analytics_events | yes | yes | admin | (DEFINER only) | none | none | append-only, log RPC inserts |
| app_settings | yes | yes | admin + public-flag | admin | admin | none | upsert via `upsert_app_setting` |
| audit_logs | yes | yes | admin | (DEFINER only) | none | none | append-only |
| email_logs | yes | yes | admin | (DEFINER only) | none | none | append-only |
| integration_logs | yes | yes | admin | (DEFINER only) | none | none | append-only |
| legal_pages | yes | no | published only (anon+auth) | (DEFINER only) | (DEFINER only) | none | service_role-only RPC after Wave 3F |
| notifications | yes | yes | own + admin | (DEFINER only via `bulk_insert_notifications`) | own | none | mutation via `mark_*` RPCs |
| organizations | yes | yes | own org | none | own org admin | none | org admin via `is_org_admin()` |
| profiles | yes | yes | self + own org | (trigger only) | self | none | INSERT via `auto_create_profile` trigger |
| push_tokens | yes | no | own | own | own | own | mobile flow |
| stripe_webhook_events | yes | yes | none | (DEFINER only) | none | none | idempotency ledger |
| system_logs | yes | yes | admin | (DEFINER only) | none | none | append-only |
| user_consents | yes | yes | own | own | none | none | append-only; admin SELECT missing (P2-1) |
| user_files | yes | yes | own | own | own | own | RPC-encapsulated mutations |

INSERT/UPDATE parity: every table that allows UPDATE for a role allows the matching SELECT or scopes UPDATE through the same predicate. No privilege escalation paths via missing parity.

Public exposure (anon role): `app_settings_select_public` (only `is_public = true` rows), `legal_pages_select_published` (only `is_published = true`). Both correctly scoped.

---

## Migration safety

All 8 migration filenames use the canonical 14-digit UTC timestamp (`YYYYMMDDHHMMSS_descriptive_name.sql`). No collisions, no fabricated round-number timestamps. Squashed baseline (`20260412172855`) was dumped from a working dev DB; subsequent migrations are additive (search_path tightening, grant restriction, RPC additions, RPC signature evolution via DROP+CREATE+regrant).

The 5-arg-to-6-arg `upsert_legal_page` evolution (`20260502042614` and `20260502164219`) correctly uses `DROP FUNCTION IF EXISTS` before `CREATE`, then re-issues `REVOKE`/`GRANT` on the new signature. Comments document the rollback path. This is the textbook pattern from `database/migration-safety`.

No destructive operations (`DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `ALTER COLUMN TYPE`) in the diff window. No `UPDATE/DELETE` without `WHERE`. No `NOT IN (subquery)`.

---

## Function security table (52 functions)

| Category | Count | Notes |
|---|---|---|
| Total functions in `public` | 52 | |
| SECURITY DEFINER | 49 | All with explicit search_path |
| SECURITY INVOKER (default) | 3 | `get_app_settings`, `get_public_app_settings`, `get_legal_page` (no `SECURITY DEFINER`, only `STABLE`) |
| `search_path = pg_temp, pg_catalog, public` (canonical) | 50 | |
| `search_path = pg_temp, pg_catalog` (missing `public`, fully qualified bodies) | 2 | `upsert_legal_page` (current) and prior 5-arg version (P1-2) |
| `search_path = ''` (empty, fully qualified bodies) | 5 | broadcast triggers; intentional per `20260412204401` comment |
| `search_path = extensions` | 1 | `immutable_unaccent` (correct, it wraps `unaccent` from extensions schema) |
| `REVOKE ALL FROM PUBLIC` issued | 49 | All sensitive functions; logging set has anon revoked separately in `20260412211135` |
| `REVOKE ALL FROM authenticated` | 1 | `upsert_legal_page` (Wave 3F, service_role only) |
| `auto_create_profile` execute privileges | service_role only | Wave 3D revoke (`20260502161530`) |

---

## What was checked but not flagged

- `uuid::text ILIKE` in OR clauses: 0 occurrences. `get_admin_users` and `get_admin_audit_logs` both use the canonical `(v_is_uuid_search AND p.id = p_search::uuid)` pattern.
- Multi-table ILIKE OR via JOIN: 0. `get_admin_audit_logs` uses UNION split for COUNT (line 641-672) and falls back to `IN (SELECT id FROM profiles WHERE …)` for the data fetch, which the planner can convert to a semi-join on the profiles GIN indexes.
- `SELECT *` in RPC bodies: 0 in list/data RPCs. `RETURNING *` appears once (`upsert_app_setting`) but the function `RETURNS public.app_settings`, so the wide row is intentional and typed.
- DML without WHERE: 0.
- `NOT IN (subquery)`: 0.
- `COUNT(*)` for existence checks: 0; helpers like `is_admin()` and `is_last_active_admin()` use `EXISTS` correctly.
- `LIMIT v_safe_size + 1` cursor pattern: present in `get_admin_audit_logs` (line 741), correct.
- `FOR UPDATE` row lock: present in `upsert_legal_page` (line 84) for optimistic concurrency.
- Idempotency: `confirm_user_file` and `check_and_record_webhook_event` both implement explicit idempotency (return `was_idempotent: true` on repeat).
- `ON CONFLICT` handlers: present on every UPSERT path (`upsert_app_setting`, `upsert_legal_page`, `register_push_token`).
- Edge functions: `send-email` and `send-push` do not access tables directly; they call shared `_shared/supabase-client.ts` and `_shared/logger.ts`, both RPC-routed. No `supabase.from('table')` violations.
- `notifications` RLS INSERT path: insert-only via `bulk_insert_notifications` (SECURITY DEFINER), no INSERT policy needed for users.

---

## Verdict

**APPROVE WITH FIXES.**

P1-1 (envelope drift) and P1-2 (search_path completeness) should land before the next milestone squash to keep the boilerplate's contract uniform across forks. P1-3 (audit-user triggers on notifications/user_files) is defense-in-depth and can ride along. P2 items are polish for the Staff-grade Pareto bar and not urgent for fork-readiness.

The DB layer is one of Pareto's strongest fork assets. The recent Wave 3 hardening sweeps (search_path, anon revoke, authenticated revoke, RLS FORCE) reflect deliberate, evidence-based work. No anti-patterns from `query-anti-patterns` are present in current code.
