-- Follow-up to 20260510214510 (admin_update_user_profile + avatar storage RLS).
--
-- Two changes, one migration:
--
-- 1) Realtime coverage: extend broadcast_admin_users_change to fire on the
--    fields editable from the admin Edit User dialog (first_name, last_name,
--    avatar_url, email). The original trigger only covered role/active flags,
--    leaving name/avatar/email edits invisible to other admins watching the
--    table.
--
-- 2) Server-side audit: move audit logging into admin_update_user_profile.
--    Client-side fire-and-forget audit can be skipped by closing the tab
--    between the RPC response and the React Query onSuccess. Inlining the
--    log_audit_event call into the SECURITY DEFINER RPC makes the audit row
--    atomic with the profile UPDATE. Captures before/after for each field
--    that actually changed.

BEGIN;

------------------------------------------------------------------
-- 1) Extend realtime broadcast to cover editable profile fields
------------------------------------------------------------------

-- DROP first because CREATE OR REPLACE TRIGGER cannot change the column list.
DROP TRIGGER IF EXISTS "broadcast_admin_users_change" ON "public"."profiles";

CREATE TRIGGER "broadcast_admin_users_change"
  AFTER INSERT OR DELETE OR UPDATE OF
    "app_role", "is_active", "deactivated_at",
    "first_name", "last_name", "avatar_url", "email"
  ON "public"."profiles"
  FOR EACH ROW
  EXECUTE FUNCTION "public"."broadcast_admin_users_change"();

COMMENT ON TRIGGER "broadcast_admin_users_change" ON "public"."profiles" IS
  'Broadcasts Realtime event on admin-relevant profiles changes. Extended in 20260510221902 to cover name/avatar/email so the admin Edit User dialog refreshes other admin sessions live.';

------------------------------------------------------------------
-- 2) Move audit logging into admin_update_user_profile (server-side)
------------------------------------------------------------------

CREATE OR REPLACE FUNCTION "public"."admin_update_user_profile"(
  "p_user_id"       "uuid",
  "p_first_name"    "text" DEFAULT NULL,
  "p_last_name"     "text" DEFAULT NULL,
  "p_avatar_url"    "text" DEFAULT NULL,
  "p_clear_avatar"  boolean DEFAULT false
) RETURNS "json"
LANGUAGE "plpgsql"
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_actor_id       uuid;
  v_before         public.profiles;
  v_after          public.profiles;
  v_before_data    jsonb;
  v_after_data     jsonb;
BEGIN
  -- Auth gate: caller must be an active platform admin.
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_actor_id := auth.uid();

  -- Load existing profile (lock the row so audit before/after is consistent).
  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Apply changes with PG17-safe GUC bypass for protect_profile_fields().
  -- BEGIN/EXCEPTION/END guarantees the GUC is reset on success and failure.
  BEGIN
    PERFORM set_config('app.bypass_trigger', 'true', true);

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

    PERFORM set_config('app.bypass_trigger', 'false', true);
  EXCEPTION
    WHEN OTHERS THEN
      PERFORM set_config('app.bypass_trigger', 'false', true);
      RAISE;
  END;

  -- Build audit payload with ONLY the fields that actually changed.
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

  -- Only write an audit row if at least one field changed (covers the
  -- no-op call path; UI prevents these but defense in depth).
  IF v_after_data <> '{}'::jsonb THEN
    PERFORM public.log_audit_event(
      p_user_id     => v_actor_id,
      p_action      => 'user.profile_updated',
      p_entity_type => 'user',
      p_entity_id   => p_user_id::text,
      p_before_data => v_before_data,
      p_after_data  => v_after_data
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
$$;

COMMENT ON FUNCTION "public"."admin_update_user_profile"(
  "uuid", "text", "text", "text", boolean
) IS 'Admin edits another user''s profile (name/avatar). is_admin() guard, PG17 GUC bypass for protect_profile_fields, atomic audit row via log_audit_event with before/after of changed fields only.';

-- Grants remain unchanged: REVOKE PUBLIC/anon, GRANT authenticated/service_role.
-- log_audit_event is granted to service_role only; SECURITY DEFINER context
-- on this function is what allows the inner PERFORM to succeed.

COMMIT;
