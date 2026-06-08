-- Data API grant alignment with Supabase's new default (rollout 2026-05-30 new
-- projects, 2026-10-30 all projects).
--
-- WHY THIS FILE EXISTS (read before deleting or "cleaning up"):
-- Supabase changed the default so tables in `public` are NOT auto-exposed to the
-- Data API (PostgREST / supabase-js / GraphQL). Pre-change, every project shipped
--   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
--     GRANT ALL ON TABLES/SEQUENCES TO anon, authenticated, service_role;
--     GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
-- so EVERY new object was reachable by anon/authenticated automatically. The
-- squashed baseline (20260524035451) captured exactly that old config via pg_dump.
-- This migration brings Pareto to the NEW Supabase default so forks inherit the
-- aligned posture instead of silently re-introducing the old auto-grant behavior.
--
-- Authoritative source for the exact new-default SQL:
--   https://supabase.com/docs/guides/api/securing-your-api  (the four REVOKEs verbatim)
--   https://github.com/orgs/supabase/discussions/45329       (announcement + SQL)
--
-- SCOPE (three sections, forward-only + idempotent):
--   1. Default privileges: match the new Supabase default (affects FUTURE objects only;
--      existing tables/functions keep their current ACLs, so nothing breaks today).
--   2. anon table ACLs: drop the inert auto-grants on tables with no anon-facing policy;
--      keep SELECT only where an anon policy exists (app_settings, legal_pages).
--   3. authenticated table ACLs: ALL -> CRUD on user-data tables (TRUNCATE/REFERENCES/
--      TRIGGER are unreachable via the Data API and not part of any policy).
--
-- DELIBERATELY NOT TOUCHED (would regress prior hardening):
--   * service_role grants: tuned per-table by the logging-hardening migrations
--     (20260531213337, 20260601010317). service_role retains the broader DML floor
--     those migrations established as the trusted boundary. Left exactly as-is.
--   * Log / append-only tables (audit_logs, system_logs, integration_logs, email_logs,
--     analytics_events, email_events, user_activity): the hardening migrations already
--     revoked write DML from authenticated (leaving SELECT only). Re-granting CRUD here
--     would UNDO that. So Section 3 covers user-data tables ONLY.
--   * hypopg_list_indexes / hypopg_hidden_indexes: hypopg extension objects, not user
--     data. Extension-managed; out of scope.
--   * GRANT USAGE ON SCHEMA public: unchanged by Supabase's new default; not touched.
--
-- NOT a live vulnerability: every table has RLS enabled with restrictive policies, so
-- the anon grants removed below were already inert (RLS blocked the rows). This is
-- least-privilege hygiene + default-config alignment, not an incident fix.
--
-- Re-running is safe: REVOKE of an absent privilege is a no-op; GRANT is idempotent.
--
-- No DOWN script (the standard asks for one): Supabase's linear migration model never
-- auto-runs a down, and this is grant-only + idempotent, so the "rollback" is simply
-- re-applying the old GRANT ALL block. Documented here per migration-safety so the omission
-- is intentional, not an oversight.

-- ============================================================================
-- Section 1: align default privileges to the new Supabase default.
-- Affects only objects created AFTER this migration. From here on, a new table /
-- sequence / function in `public` is NOT auto-granted to anon/authenticated/
-- service_role; the creating migration MUST grant explicitly (see
-- agent-os/standards/database/migration-safety.md "Data API grant alignment").
-- ============================================================================
-- Supabase's documented migration revokes just SELECT,INSERT,UPDATE,DELETE because
-- their newer baseline default was exactly those four. Pareto's squashed baseline used
-- GRANT ALL, so a 4-DML revoke would leave TRUNCATE/REFERENCES/TRIGGER as residue in the
-- default ACL. We REVOKE ALL to reach the pristine new-project state (empty default ACL
-- for these roles). Data-API behavior is identical (PostgREST only uses the 4 DML); the
-- broader revoke just removes non-Data-API residue. FOR ROLE postgres only: migrations
-- and users create objects as postgres. The FOR ROLE supabase_admin defaults are
-- Supabase-internal and present in pristine projects too, so they are left untouched.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON SEQUENCES FROM anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON FUNCTIONS FROM anon, authenticated, service_role;

-- This line is the load-bearing one. Postgres grants every newly created function an
-- IMPLICIT `EXECUTE TO PUBLIC` that ALTER DEFAULT PRIVILEGES on the named roles does not
-- touch. This default-privilege REVOKE strips that implicit PUBLIC-execute from future
-- functions, closing the exact gap that migration 20260531032538 had to remediate by hand.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON FUNCTIONS FROM PUBLIC;

-- ============================================================================
-- Section 2: anon table ACLs (least privilege on existing tables).
-- Revoke anon from every user table, then re-grant SELECT only where an
-- anon-facing policy exists:
--   * app_settings : policy "app_settings_select_public"  (is_public = true)
--   * legal_pages  : policy "legal_pages_select_published" (is_published = true)
-- All other tables have NO anon policy -> anon keeps nothing.
-- ============================================================================
REVOKE ALL ON TABLE
  public.analytics_events,
  public.app_settings,
  public.audit_logs,
  public.email_logs,
  public.email_events,
  public.integration_logs,
  public.legal_pages,
  public.notifications,
  public.organizations,
  public.profiles,
  public.push_tokens,
  public.system_logs,
  public.user_activity,
  public.user_consents,
  public.user_files
FROM anon;

GRANT SELECT ON TABLE public.app_settings, public.legal_pages TO anon;

-- ============================================================================
-- Section 3: authenticated table ACLs on USER-DATA tables (ALL -> CRUD).
-- Log / append-only tables are intentionally excluded (hardening migrations left
-- authenticated with SELECT only there; not loosened). RLS still gates rows.
--
-- INTENTIONAL uniform CRUD (not per-policy-verb): some of these tables have narrower
-- policy coverage than the grant (e.g. notifications/organizations have only SELECT+UPDATE
-- policies; user_consents only SELECT+INSERT; profiles' INSERT policy is CHECK(false)).
-- The extra INSERT/DELETE/UPDATE verbs are INERT: RLS denies the row when no policy permits
-- it, so an authenticated DELETE on organizations affects zero rows. We keep uniform CRUD
-- on purpose: it is the Supabase-documented per-table pattern, and it means a fork that LATER
-- adds (say) a notifications INSERT policy does not also have to remember to re-GRANT. The
-- grant caps the verb; RLS gates the row; you need both. user_activity below is the one
-- exception (kept SELECT-only) because it is admin-read-only with no write path at all.
-- ============================================================================
REVOKE ALL ON TABLE
  public.profiles,
  public.organizations,
  public.notifications,
  public.push_tokens,
  public.user_files,
  public.user_consents,
  public.app_settings,
  public.legal_pages
FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.organizations,
  public.notifications,
  public.push_tokens,
  public.user_files,
  public.user_consents,
  public.app_settings,
  public.legal_pages
TO authenticated;

-- user_activity is admin-read-only (its only policy is "user_activity_admin_read",
-- SELECT for authenticated; no write policy). It was NOT covered by the logging-
-- hardening migrations, so it still carried the baseline GRANT ALL TO authenticated
-- (TRUNCATE/REFERENCES/TRIGGER included). Bring it in line with its read-only siblings
-- (audit_logs, system_logs, ...): SELECT only.
REVOKE ALL ON TABLE public.user_activity FROM authenticated;
GRANT SELECT ON TABLE public.user_activity TO authenticated;
