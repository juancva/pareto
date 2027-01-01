CREATE FUNCTION private.app_roles()
RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT ARRAY['admin', 'standard']
$$;
GRANT EXECUTE ON FUNCTION private.app_roles() TO service_role;

CREATE TABLE public.profiles (
  id               uuid        CONSTRAINT profiles_pkey PRIMARY KEY,
  public_id        text        NOT NULL DEFAULT private.new_public_id('user')
                               CONSTRAINT profiles_public_id_format CHECK (public_id ~ '^user_[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{16}$'),
  email            text        NOT NULL,
  first_name       text        CONSTRAINT profiles_first_name_max_length CHECK (first_name IS NULL OR char_length(first_name) <= 100),
  last_name        text        CONSTRAINT profiles_last_name_max_length CHECK (last_name IS NULL OR char_length(last_name) <= 100),
  avatar_url       text        CONSTRAINT profiles_avatar_url_max_length CHECK (avatar_url IS NULL OR char_length(avatar_url) <= 2048),
  theme_preference text        NOT NULL DEFAULT 'light' CHECK (theme_preference IN ('light', 'dark', 'system')),
  app_role         text        NOT NULL DEFAULT 'standard' CONSTRAINT profiles_app_role_check CHECK (app_role = ANY (private.app_roles())),
  is_active        boolean     NOT NULL DEFAULT true,
  deactivated_at   timestamptz,
  deactivated_by   uuid        CONSTRAINT profiles_deactivated_by_fkey REFERENCES public.profiles(id) ON DELETE SET NULL,
  welcomed_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid        CONSTRAINT profiles_created_by_fkey REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  updated_by       uuid        CONSTRAINT profiles_updated_by_fkey REFERENCES public.profiles(id) ON DELETE SET NULL,
  deleted_at       timestamptz,
  deleted_by       uuid        CONSTRAINT profiles_deleted_by_fkey REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT profiles_active_state_agrees CHECK (is_active = (deactivated_at IS NULL))
);

CREATE FUNCTION private.person_search_text(p_first_name text, p_last_name text, p_email text)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT private.immutable_unaccent(coalesce(p_first_name || ' ', '') || coalesce(p_last_name || ' ', '') || p_email)
$$;
GRANT EXECUTE ON FUNCTION private.person_search_text(text, text, text) TO service_role;

CREATE UNIQUE INDEX profiles_public_id_key ON public.profiles (public_id);
CREATE INDEX idx_profiles_email ON public.profiles (email);
CREATE INDEX idx_profiles_active_admins ON public.profiles (id) WHERE app_role = 'admin' AND is_active AND deleted_at IS NULL;
CREATE INDEX idx_profiles_search_trgm ON public.profiles
  USING gin (private.person_search_text(first_name, last_name, email) extensions.gin_trgm_ops);

CREATE TABLE private.issuers (
  key    text PRIMARY KEY,
  issuer text UNIQUE,
  CHECK (issuer IS NOT NULL OR key = 'supabase')
);

ALTER TABLE private.issuers ENABLE ROW LEVEL SECURITY;

INSERT INTO private.issuers (key) VALUES ('supabase');

CREATE TABLE private.logins (
  issuer_key         text        NOT NULL REFERENCES private.issuers(key) ON DELETE RESTRICT,
  subject            text        NOT NULL CHECK (length(subject) BETWEEN 1 AND 255 AND subject = btrim(subject)),
  user_id            uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  migration_evidence text        UNIQUE CHECK (length(btrim(migration_evidence)) BETWEEN 1 AND 255),
  linked_at          timestamptz NOT NULL DEFAULT now(),
  linked_by          name,
  retired_at         timestamptz,
  PRIMARY KEY (issuer_key, subject),
  CHECK (user_id IS NOT NULL OR retired_at IS NOT NULL)
);

CREATE UNIQUE INDEX logins_one_active_per_issuer ON private.logins (user_id, issuer_key) WHERE retired_at IS NULL;
CREATE INDEX logins_user_idx ON private.logins (user_id);

ALTER TABLE private.logins ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION private.user_for_supabase_subject(p_subject uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT user_id FROM private.logins
  WHERE issuer_key = 'supabase' AND subject = p_subject::text AND retired_at IS NULL
$$;

CREATE FUNCTION private.supabase_subject(p_user_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id
  FROM private.logins l JOIN auth.users u ON u.id = CASE
    WHEN l.issuer_key = 'supabase' THEN l.subject::uuid END
  WHERE l.issuer_key = 'supabase' AND l.user_id = p_user_id AND l.retired_at IS NULL
    AND u.deleted_at IS NULL
$$;

CREATE FUNCTION private.usable_supabase_subject(p_user_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id FROM auth.users u
  WHERE u.id = private.supabase_subject(p_user_id)
    AND u.confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
$$;

CREATE FUNCTION private.confirmed_email(p_user_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT lower(email) FROM auth.users
  WHERE id = private.supabase_subject(p_user_id) AND email_confirmed_at IS NOT NULL
$$;

CREATE FUNCTION private.session_actor(p_include_inactive boolean)
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  RETURN (
    WITH token AS (SELECT auth.jwt() AS claims),
    verified_context AS (
      SELECT i.key, token.claims->>'sub' AS subject,
             CASE WHEN pg_input_is_valid(token.claims->>'session_id', 'uuid')
                  THEN (token.claims->>'session_id')::uuid END AS session_id
      FROM token
      JOIN private.issuers i ON i.issuer = token.claims->>'iss' AND i.key = 'supabase'
      WHERE token.claims->'aud' IN ('"authenticated"'::jsonb, '["authenticated"]'::jsonb)
        AND token.claims->>'role' = 'authenticated'
        AND coalesce(token.claims->>'is_anonymous', 'false') = 'false'
        AND CASE WHEN jsonb_typeof(token.claims->'exp') = 'number'
                 THEN (token.claims->>'exp')::numeric > extract(epoch FROM now())
                 ELSE false END
    )
    SELECT p.id
    FROM verified_context vc
    JOIN auth.sessions s ON s.id = vc.session_id AND s.user_id::text = vc.subject
    JOIN auth.users u ON u.id = s.user_id
    JOIN private.logins l ON l.issuer_key = vc.key AND l.subject = vc.subject
    JOIN public.profiles p ON p.id = l.user_id
    WHERE s.oauth_client_id IS NULL
      AND (s.not_after IS NULL OR s.not_after > now())
      AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until <= now())
      AND l.retired_at IS NULL AND p.deleted_at IS NULL
      AND (p_include_inactive OR p.is_active)
  );
END;
$$;

CREATE FUNCTION public.get_my_actor_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT private.session_actor(false)
$$;
GRANT EXECUTE ON FUNCTION public.get_my_actor_id() TO authenticated, service_role;

CREATE FUNCTION private.require_active_user()
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := public.get_my_actor_id();
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated or inactive' USING ERRCODE = '28000';
  END IF;
  RETURN v_actor_id;
END;
$$;

CREATE FUNCTION private.active_admin_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT id FROM public.profiles WHERE app_role = 'admin' AND is_active AND deleted_at IS NULL
$$;

CREATE FUNCTION private.is_active_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM private.active_admin_ids() id WHERE id = p_user_id)
$$;

CREATE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT private.is_active_admin(public.get_my_actor_id())
$$;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE FUNCTION private.require_admin()
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  RETURN public.get_my_actor_id();
END;
$$;

CREATE FUNCTION private.only_unlinks_deleted_users(p_old jsonb, p_new jsonb, p_columns text[])
RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p_old <> p_new
    AND p_old - p_columns = p_new - p_columns
    AND NOT EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(p_columns) AS changed(name)
      WHERE p_new ->> changed.name IS DISTINCT FROM p_old ->> changed.name
        AND (
          p_new ->> changed.name IS NOT NULL
          OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (p_old ->> changed.name)::uuid)
        )
    )
$$;

CREATE FUNCTION private.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_allowed text[] := COALESCE(
    pg_catalog.string_to_array(
      NULLIF(pg_catalog.current_setting('app.bypass_columns', true), ''),
      ','
    ),
    '{}'::text[]
  );
  v_column text;
BEGIN
  IF pg_catalog.current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW),
       ARRAY['created_by', 'updated_by', 'deactivated_by', 'deleted_by']
     ) THEN
    RETURN NEW;
  END IF;

  FOREACH v_column IN ARRAY ARRAY[
    'email', 'app_role', 'is_active', 'deactivated_at', 'deactivated_by',
    'deleted_at', 'deleted_by', 'created_at', 'created_by'
  ] LOOP
    IF pg_catalog.to_jsonb(NEW) -> v_column IS DISTINCT FROM pg_catalog.to_jsonb(OLD) -> v_column
       AND v_column <> ALL (v_allowed) THEN
      RAISE EXCEPTION 'Cannot change %', v_column USING ERRCODE = '42501';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION private.protect_profile_fields() IS 'Add each new protected column to this list, or any function can change it.';

CREATE FUNCTION private.retire_account_logins()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE private.logins SET retired_at = now()
  WHERE user_id = OLD.id AND retired_at IS NULL;
  IF TG_OP = 'UPDATE' THEN RETURN NEW; END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER enforce_public_id BEFORE UPDATE ON public.profiles
  FOR EACH ROW WHEN (NEW.public_id IS DISTINCT FROM OLD.public_id) EXECUTE FUNCTION private.enforce_public_id();
CREATE TRIGGER protect_profile_fields BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.protect_profile_fields();
CREATE TRIGGER retire_account_logins BEFORE DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.retire_account_logins();
CREATE TRIGGER retire_closed_account_logins BEFORE UPDATE OF deleted_at ON public.profiles
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION private.retire_account_logins();
CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_audit_user();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW WHEN (NEW.welcomed_at IS NOT DISTINCT FROM OLD.welcomed_at) EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.profiles TO service_role;

CREATE FUNCTION private.auto_create_profile()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF private.user_for_supabase_subject(NEW.id) IS NOT NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, email, created_by, updated_by)
  VALUES (NEW.id, NEW.email, NEW.id, NEW.id);

  INSERT INTO private.logins (issuer_key, subject, user_id)
  VALUES ('supabase', NEW.id::text, NEW.id);

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'auto_create_profile failed: user_id=% sqlstate=%', NEW.id, SQLSTATE;
  RAISE EXCEPTION 'Could not create the profile' USING ERRCODE = SQLSTATE;
END;
$$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.auto_create_profile();

CREATE FUNCTION private.retire_supabase_login()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE private.logins
     SET retired_at = now()
   WHERE issuer_key = 'supabase' AND subject = OLD.id::text AND retired_at IS NULL;
  IF TG_OP = 'UPDATE' THEN RETURN NEW; END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER on_auth_user_retire_binding BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.retire_supabase_login();
CREATE TRIGGER on_auth_user_soft_retire_binding BEFORE UPDATE OF deleted_at ON auth.users
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION private.retire_supabase_login();

CREATE FUNCTION private.sync_profile_email()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.set_config('app.bypass_columns', 'email', true);

  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = private.user_for_supabase_subject(NEW.id)
    AND email IS DISTINCT FROM NEW.email;

  PERFORM pg_catalog.set_config('app.bypass_columns', '', true);

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_email_changed AFTER UPDATE OF email, email_confirmed_at ON auth.users
  FOR EACH ROW WHEN (
    NEW.email IS NOT NULL
    AND (OLD.email IS DISTINCT FROM NEW.email OR (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL))
  ) EXECUTE FUNCTION private.sync_profile_email();
CREATE TRIGGER on_auth_user_replaced_login AFTER INSERT ON auth.users
  FOR EACH ROW WHEN (NEW.email IS NOT NULL AND NEW.email_confirmed_at IS NOT NULL) EXECUTE FUNCTION private.sync_profile_email();

CREATE FUNCTION private.clear_unproved_password()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.encrypted_password := NULL;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_email_proved BEFORE UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW WHEN (
    OLD.email_confirmed_at IS NULL
    AND NEW.email_confirmed_at IS NOT NULL
    AND (OLD.confirmation_sent_at IS NOT NULL OR OLD.invited_at IS NOT NULL)
    AND NEW.encrypted_password <> ''
  ) EXECUTE FUNCTION private.clear_unproved_password();

CREATE FUNCTION private.set_supabase_issuer(p_issuer text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF p_issuer IS NULL OR p_issuer !~ '^https?://[^/?#[:space:]]+/auth/v1$' THEN
    RAISE EXCEPTION 'Expected the exact Supabase Auth token issuer' USING ERRCODE = '22023';
  END IF;

  UPDATE private.issuers SET issuer = p_issuer
  WHERE key = 'supabase' AND issuer IS NULL;
  IF NOT EXISTS (
    SELECT 1 FROM private.issuers WHERE key = 'supabase' AND issuer = p_issuer
  ) THEN
    RAISE EXCEPTION 'Unexpected Supabase Auth token issuer' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_claims jsonb := event->'claims';
  v_role text;
BEGIN
  IF v_claims->>'sub' IS DISTINCT FROM event->>'user_id'
     OR NOT coalesce(v_claims->'aud' IN ('"authenticated"'::jsonb, '["authenticated"]'::jsonb), false)
     OR v_claims->>'role' IS DISTINCT FROM 'authenticated' THEN
    RETURN event;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM private.issuers WHERE key = 'supabase' AND issuer = v_claims->>'iss') THEN
    PERFORM private.set_supabase_issuer(v_claims->>'iss');
  END IF;

  SELECT p.app_role INTO v_role FROM public.profiles p
  WHERE p.id = private.user_for_supabase_subject((event->>'user_id')::uuid)
    AND p.is_active AND p.deleted_at IS NULL;

  RETURN jsonb_set(event, '{claims,app_role}', to_jsonb(coalesce(v_role, 'standard')));
END;
$$;
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;

CREATE FUNCTION private.bind_verified_login(
  p_issuer text,
  p_subject text,
  p_user_id uuid,
  p_migration_evidence text
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_key text;
  v_bound_user uuid;
BEGIN
  SELECT key INTO STRICT v_key FROM private.issuers WHERE issuer = p_issuer;
  IF p_migration_evidence IS NULL OR p_migration_evidence <> btrim(p_migration_evidence)
     OR length(p_migration_evidence) NOT BETWEEN 1 AND 255
     OR (v_key = 'supabase' AND NOT coalesce(pg_input_is_valid(p_subject, 'uuid'), false)) THEN
    RAISE EXCEPTION 'Verified migration correspondence required' USING ERRCODE = '22023';
  END IF;

  IF v_key = 'supabase' AND p_subject IS DISTINCT FROM (p_subject::uuid)::text THEN
    RAISE EXCEPTION 'Expected a canonical Supabase subject' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.profiles
  WHERE id = p_user_id AND is_active AND deleted_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account is not active' USING ERRCODE = '42501';
  END IF;

  INSERT INTO private.logins (issuer_key, subject, user_id, migration_evidence, linked_by)
  VALUES (v_key, p_subject, p_user_id, p_migration_evidence, session_user)
  ON CONFLICT DO NOTHING;

  SELECT user_id INTO v_bound_user
  FROM private.logins
  WHERE issuer_key = v_key AND subject = p_subject AND user_id = p_user_id
    AND migration_evidence = p_migration_evidence AND linked_by = session_user
    AND retired_at IS NULL;

  IF v_bound_user IS NULL THEN
    RAISE EXCEPTION 'Login or migration evidence is already associated' USING ERRCODE = '23505';
  END IF;
  RETURN v_bound_user;
END;
$$;

CREATE FUNCTION public.get_supabase_login_subject(
  p_actor_id uuid,
  p_user_id uuid,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS TABLE(subject uuid, email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_user public.profiles;
BEGIN
  PERFORM private.assert_internal_role();
  IF NOT private.is_active_admin(p_actor_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = p_actor_id THEN
    RAISE EXCEPTION 'An admin changes their own login from their account' USING ERRCODE = 'ACC01';
  END IF;

  SELECT * INTO v_user FROM public.profiles WHERE id = p_user_id AND deleted_at IS NULL;
  IF v_user.id IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_user.app_role = 'admin' THEN
    RAISE EXCEPTION 'An admin cannot change the login of another admin' USING ERRCODE = 'ACC02';
  END IF;
  IF v_user.updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  RETURN QUERY SELECT u.id, u.email::text FROM auth.users u WHERE u.id = private.supabase_subject(p_user_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_supabase_login_subject(uuid, uuid, timestamptz) TO service_role;

CREATE FUNCTION public.get_my_profile()
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_result json;
  v_user_id uuid := private.session_actor(true);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  SELECT json_build_object(
    'id',                      p.id,
    'email',                   p.email,
    'first_name',              p.first_name,
    'last_name',               p.last_name,
    'avatar_url',              p.avatar_url,
    'theme_preference',        p.theme_preference,
    'app_role',                p.app_role,
    'is_active',               p.is_active,
    'updated_at',              p.updated_at
  ) INTO v_result
  FROM public.profiles p
  WHERE p.id = v_user_id
    AND p.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

CREATE FUNCTION private.assert_profile_fields(p_user_id uuid, p_first_name text, p_last_name text, p_avatar_url text)
RETURNS void
LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
BEGIN
  IF length(p_first_name) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'first_name must be between 2 and 100 characters' USING ERRCODE = '22023';
  END IF;

  IF length(p_last_name) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'last_name must be between 2 and 100 characters' USING ERRCODE = '22023';
  END IF;

  IF length(p_avatar_url) > 2048 OR p_avatar_url !~ ('^' || p_user_id || '/[^/?]+$') THEN
    RAISE EXCEPTION 'avatar_url must be a path in the folder of the person, such as <user id>/photo.webp'
      USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE FUNCTION public.update_my_profile(
  p_expected_updated_at timestamptz,
  p_first_name text DEFAULT NULL,
  p_last_name text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL,
  p_theme_preference text DEFAULT NULL,
  p_clear_avatar_url boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid        uuid;
  v_updated_at timestamptz;
BEGIN
  v_uid := private.require_active_user();

  p_first_name       := TRIM(p_first_name);
  p_last_name        := TRIM(p_last_name);
  p_theme_preference := NULLIF(TRIM(p_theme_preference), '');

  PERFORM private.assert_profile_fields(v_uid, p_first_name, p_last_name, p_avatar_url);

  IF p_theme_preference IS NOT NULL AND p_theme_preference NOT IN ('light', 'dark', 'system') THEN
    RAISE EXCEPTION 'theme_preference must be one of: light, dark, system'
      USING ERRCODE = '22023';
  END IF;

  SELECT updated_at INTO v_updated_at
  FROM public.profiles
  WHERE id = v_uid AND deleted_at IS NULL
  FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;
  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  UPDATE public.profiles
  SET
    first_name = COALESCE(p_first_name, first_name),
    last_name = COALESCE(p_last_name, last_name),
    avatar_url = CASE
      WHEN p_clear_avatar_url THEN NULL
      WHEN p_avatar_url IS NOT NULL THEN p_avatar_url
      ELSE avatar_url
    END,
    theme_preference = COALESCE(p_theme_preference, theme_preference),
    updated_by = v_uid
  WHERE id = v_uid;

  RETURN public.get_my_profile();
END;
$$;
GRANT EXECUTE ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, boolean) TO authenticated;

CREATE TABLE public.user_activity (
  user_id        uuid        PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_active_at timestamptz NOT NULL DEFAULT now()
) WITH (fillfactor = 80);
COMMENT ON TABLE public.user_activity IS 'No secondary index on purpose: an index on last_active_at would stop in-place updates.';

ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.user_activity TO service_role;

CREATE FUNCTION public.touch_user_activity()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := public.get_my_actor_id();
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.user_activity (user_id, last_active_at)
  VALUES (v_uid, now())
  ON CONFLICT (user_id) DO UPDATE
    SET last_active_at = now()
    WHERE public.user_activity.last_active_at < now() - interval '1 minute';
END;
$$;
GRANT EXECUTE ON FUNCTION public.touch_user_activity() TO authenticated;
