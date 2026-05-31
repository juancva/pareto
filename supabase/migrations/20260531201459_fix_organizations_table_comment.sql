-- Fix stale COMMENT on public.organizations.
--
-- The previous comment had two inaccuracies that would mislead a forker:
--   1. It referenced a non-existent `organization_members` junction table.
--      Membership is single-org-per-user: org_role lives on profiles, and RLS
--      resolves the caller's org via get_my_organization_id() (profiles.organization_id).
--   2. It said "soft-delete via is_active flag", but the column is `deleted_at`
--      (the RLS policies filter `deleted_at IS NULL`).
--
-- This migration only rewrites the table comment to match the real schema. No
-- structural change. The single-org model and the multi-org fork-time opt-in are
-- documented in ADR-0117 and docs/specs/multi-org-readiness.md.

COMMENT ON TABLE public.organizations IS 'RLS: SELECT guarded by get_my_organization_id() (a user sees only their own org, resolved from profiles.organization_id). UPDATE: org admin/owner only via is_org_admin() on their own org. INSERT: only via the auto_create_profile trigger (SECURITY DEFINER; bypasses RLS by design). DELETE: no policy by design; forks adding tenant-deletion must add an explicit DELETE policy or use a service-role RPC. Soft-delete via the deleted_at timestamp (RLS filters deleted_at IS NULL). Membership model: single-org-per-user (org_role on profiles, no organization_members junction table). Multi-org per user is a documented fork-time opt-in: see docs/specs/multi-org-readiness.md and ADR-0117.';
