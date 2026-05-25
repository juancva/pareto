-- Migration: Clarify RLS posture for tables with trigger-only INSERT path
-- Purpose: Add COMMENT ON TABLE for tables where INSERT/DELETE is intentionally
--          absent from RLS policies. Without comments, reviewers cannot distinguish
--          a genuine policy gap from a deliberate design decision.
-- Schema changes: NONE (comment-only migration, safe to apply without db reset)
-- ADR reference: implied by ADR-0011 (RLS pragmatic) + ADR-0072 (RLS silent failures)

-- organizations: INSERT handled exclusively by auto_create_profile trigger.
-- The trigger runs as SECURITY DEFINER and bypasses RLS by design so a new
-- user row in auth.users atomically creates both profile and organization
-- without requiring the user to have INSERT privilege.
-- There is no DELETE policy by design; forks adding tenant-deletion flows must
-- add an explicit DELETE policy or a service-role RPC.
COMMENT ON TABLE public.organizations IS
  'RLS: SELECT/UPDATE guarded by membership (organization_members). '
  'INSERT: only via auto_create_profile trigger (SECURITY DEFINER; bypasses RLS by design). '
  'DELETE: no policy by design — forks adding tenant-deletion must add an explicit '
  'DELETE policy or use a service-role RPC. Soft-delete via is_active flag preferred.';

-- profiles: same trigger-only INSERT rationale as organizations.
-- No DELETE policy by design; use deactivate_user RPC for soft-delete.
-- Forks needing hard-delete (GDPR right-to-erasure) must add an explicit policy
-- or a service-role RPC and document the data-retention impact.
COMMENT ON TABLE public.profiles IS
  'RLS: SELECT own (auth.uid() = id), UPDATE own. '
  'INSERT: only via auto_create_profile trigger (SECURITY DEFINER; bypasses RLS by design). '
  'DELETE: no policy by design — use deactivate_user RPC for soft-delete. '
  'Forks needing hard-delete (GDPR erasure) must add explicit policy or service-role RPC.';

-- push_tokens: device-fingerprint table. No audit columns by design because token
-- rotation is high-frequency (every app launch on iOS/Android) and the audit value
-- is minimal (the meaningful event is the notification send, not the token upsert).
-- Forks needing token-rotation audit trails must add created_at/updated_at columns
-- and a trigger before relying on this table for compliance purposes.
COMMENT ON TABLE public.push_tokens IS
  'Device fingerprint table for push notification targeting. '
  'No audit columns (created_at/updated_at/created_by) by design: token rotation '
  'is high-frequency and audit value is minimal — the meaningful audit event is '
  'the notification send, recorded in integration_logs. '
  'Forks needing rotation audit must add audit columns + trigger explicitly.';
