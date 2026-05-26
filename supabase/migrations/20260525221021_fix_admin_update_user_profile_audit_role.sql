-- Fix: admin_update_user_profile failed for authenticated admin callers.
--
-- Root cause (found via TestSprite TC013 on a clean stack, 2026-05-25):
-- The RPC wrote its audit row through public.log_audit_event(), whose role gate
-- (public.assert_internal_role) only accepts service_role/supabase_admin/postgres
-- (or 'none' for direct psql). A real admin edits a user through PostgREST with the
-- session role = 'authenticated'. SECURITY DEFINER changes current_user (to postgres)
-- but NOT the `role` GUC, so the gate saw 'authenticated' and raised
-- 'service_role required' (42501). The whole transaction aborted, so the admin's
-- profile edit failed and the UI surfaced "You don't have permission".
--
-- Fix: write the audit row with a direct INSERT, exactly like update_user_app_role
-- and update_member_role were already changed to do in the 2026-05-23 review-loop
-- regression fix. This RPC is SECURITY DEFINER owned by postgres, so it holds the
-- INSERT privilege on public.audit_logs and does not need the helper's role gate.
--
-- Standard: agent-os/standards/supabase/security-definer-trigger-bypass.md

CREATE OR REPLACE FUNCTION public.admin_update_user_profile(
  p_user_id uuid,
  p_first_name text DEFAULT NULL,
  p_last_name text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL,
  p_clear_avatar boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor_id    uuid;
  v_before      public.profiles;
  v_after       public.profiles;
  v_before_data jsonb;
  v_after_data  jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_actor_id := auth.uid();

  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- No bypass: none of (first_name, last_name, avatar_url, updated_at) is
  -- a protected column on profiles. Removing the prior app.bypass_trigger
  -- closes the trigger-bypass scope finding.
  UPDATE public.profiles
     SET first_name = COALESCE(p_first_name, first_name),
         last_name  = COALESCE(p_last_name,  last_name),
         avatar_url = CASE
                        WHEN p_clear_avatar THEN NULL
                        ELSE COALESCE(p_avatar_url, avatar_url)
                      END,
         updated_at = now()
   WHERE id = p_user_id
   RETURNING * INTO v_after;

  -- Silent-success guard (from 20260514040329): catch a future WHERE drift.
  IF v_after.id IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002', HINT = 'profile_update_no_rows';
  END IF;

  -- Audit only the fields that actually changed.
  v_before_data := '{}'::jsonb;
  v_after_data  := '{}'::jsonb;

  IF v_before.first_name IS DISTINCT FROM v_after.first_name THEN
    v_before_data := v_before_data || jsonb_build_object('first_name', v_before.first_name);
    v_after_data  := v_after_data  || jsonb_build_object('first_name', v_after.first_name);
  END IF;

  IF v_before.last_name IS DISTINCT FROM v_after.last_name THEN
    v_before_data := v_before_data || jsonb_build_object('last_name', v_before.last_name);
    v_after_data  := v_after_data  || jsonb_build_object('last_name', v_after.last_name);
  END IF;

  IF v_before.avatar_url IS DISTINCT FROM v_after.avatar_url THEN
    v_before_data := v_before_data || jsonb_build_object('avatar_url', v_before.avatar_url);
    v_after_data  := v_after_data  || jsonb_build_object('avatar_url', v_after.avatar_url);
  END IF;

  -- Direct INSERT (skips assert_internal_role gate which would reject authenticated
  -- callers). This RPC is SECURITY DEFINER owned by postgres, so INSERT privilege is
  -- held. Mirrors update_user_app_role / update_member_role (2026-05-23 regression fix).
  IF v_after_data <> '{}'::jsonb THEN
    INSERT INTO public.audit_logs (
      user_id, action, entity_type, entity_id, before_data, after_data
    ) VALUES (
      v_actor_id,
      'user.profile_updated',
      'user',
      p_user_id::text,
      v_before_data,
      v_after_data
    );
  END IF;

  RETURN json_build_object(
    'id',         v_after.id,
    'first_name', v_after.first_name,
    'last_name',  v_after.last_name,
    'avatar_url', v_after.avatar_url,
    'updated_at', v_after.updated_at
  );
END;
$function$;

COMMENT ON FUNCTION public.admin_update_user_profile(uuid, text, text, text, boolean) IS
  'Admin edits another user profile (name/avatar). is_admin() guard, post-UPDATE null check (2026-05-14), audit row via DIRECT INSERT into audit_logs (NOT log_audit_event, whose role gate rejects authenticated callers; fix 2026-05-25). No trigger bypass: none of the mutated columns is protected.';
