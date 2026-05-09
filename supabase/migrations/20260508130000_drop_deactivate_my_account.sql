-- Drop self-service deactivation RPC.
--
-- The `Danger zone` UI (apps/web/components/account/danger-zone.tsx) was the only
-- caller of `deactivate_my_account()`. That UI is being removed from the template
-- as a fork-decision feature: account deactivation as a self-service flow is
-- product-specific (support workflows, retention policy, audit requirements).
--
-- Admin-driven deactivation remains intact:
--   - `deactivate_user(p_user_id uuid)` (admin -> other user)
--   - `reactivate_user(p_user_id uuid)` (admin -> other user)
--
-- The `protect_profile_fields()` trigger and `is_active` / `deactivated_at` /
-- `deactivated_by` columns on `profiles` remain (admin RPCs + `requireActiveUser`
-- guard depend on them).
--
-- Related: ADR-0034 (custom GUC trigger bypass) still applies to the admin RPCs.

DROP FUNCTION IF EXISTS public.deactivate_my_account();
