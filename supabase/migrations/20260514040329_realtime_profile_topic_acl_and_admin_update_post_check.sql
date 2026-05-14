-- Realtime topic ACL + admin update post-check
--
-- Addresses two security findings from the 2026-05-13 review:
--
-- 1) P0 — `user:{userId}:profile` broadcast topic was public (`realtime.send(..., false)`).
--    Any authenticated user who knew another user's UUID could subscribe and observe
--    timing/presence (and any future payload field). Switch to private broadcast +
--    add RLS policy on `realtime.messages` so only the owner of the topic can receive.
--
-- 2) P1 — `admin_update_user_profile` (v2, 20260510221902) checks `IF NOT FOUND`
--    after the initial SELECT, but never checks that the UPDATE RETURNING produced
--    a row. If the UPDATE WHERE clause ever drifts (e.g., adding `deleted_at IS NULL`),
--    RETURNING produces zero rows and the function returns a JSON object full of
--    NULLs to the caller as if the update succeeded. Add a post-UPDATE guard.
--
-- Both fixes are non-destructive: rolling back to the prior trigger / function is
-- a CREATE OR REPLACE of the earlier body.

BEGIN;

-- ============================================================================
-- 1) Private broadcast for profile changes
-- ============================================================================

CREATE OR REPLACE FUNCTION public.broadcast_profile_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- private=true: receivers must pass the realtime.messages SELECT policy below
  -- (only the owner of the topic). Payload stripped to the event marker so
  -- even a topic-policy regression cannot leak fields beyond "something changed".
  PERFORM realtime.send(
    jsonb_build_object('event', 'profile_updated'),
    'profile_updated',
    'user:' || NEW.id || ':profile',
    true
  );
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.broadcast_profile_change() IS
  'Broadcasts a private Realtime event on profile changes. Consumer: packages/hooks/src/use-realtime-profile.ts. Topic ACL: realtime.messages SELECT policy "Profile topic owner only".';

-- RLS policy on realtime.messages: only the owner of a `user:{uid}:profile` topic
-- can receive messages on it. Other topics in this project keep their own ACLs.
DROP POLICY IF EXISTS "Profile topic owner only" ON realtime.messages;

CREATE POLICY "Profile topic owner only"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  -- Only enforce on profile topics. Other topics are unaffected.
  (realtime.topic() NOT LIKE 'user:%:profile')
  OR (realtime.topic() = 'user:' || auth.uid()::text || ':profile')
);

-- ============================================================================
-- 2) Post-UPDATE null check on admin_update_user_profile
--
-- Replaces the body from 20260510221902. Same signature (uuid, text, text, text,
-- boolean) -> json. Adds a guard after the UPDATE RETURNING so a future WHERE
-- clause drift cannot succeed silently with zero rows.
-- ============================================================================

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

  -- Silent-success guard: if the UPDATE WHERE clause ever drifts to filter out
  -- the row (e.g., adding `deleted_at IS NULL` to the UPDATE), RETURNING
  -- produces zero rows and v_after.id is NULL. Surface as user_not_found
  -- instead of returning a JSON object full of NULLs to the caller.
  IF v_after.id IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002', HINT = 'profile_update_no_rows';
  END IF;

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
) IS 'Admin edits another user''s profile (name/avatar). is_admin() guard, PG17 GUC bypass for protect_profile_fields, atomic audit row via log_audit_event with before/after of changed fields only. Post-UPDATE null guard (2026-05-14) catches silent-success if UPDATE WHERE drift filters the row.';

COMMIT;
