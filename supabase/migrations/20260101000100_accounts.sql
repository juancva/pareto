CREATE TABLE public.profiles (
  id               uuid        CONSTRAINT profiles_new_pkey PRIMARY KEY,
  public_id        text        NOT NULL DEFAULT public.new_public_id('user')
                               CONSTRAINT profiles_public_id_format CHECK (public_id ~ '^user_[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{16}$'),
  email            text        NOT NULL,
  first_name       text        CONSTRAINT profiles_first_name_max_length CHECK (first_name IS NULL OR char_length(first_name) <= 100),
  last_name        text        CONSTRAINT profiles_last_name_max_length CHECK (last_name IS NULL OR char_length(last_name) <= 100),
  avatar_url       text        CONSTRAINT profiles_avatar_url_max_length CHECK (avatar_url IS NULL OR char_length(avatar_url) <= 2048),
  theme_preference text        NOT NULL DEFAULT 'light' CHECK (theme_preference IN ('light', 'dark', 'system')),
  app_role         text        NOT NULL DEFAULT 'standard' CONSTRAINT profiles_new_app_role_check CHECK (app_role IN ('admin', 'standard')),
  is_active        boolean     NOT NULL DEFAULT true,
  deactivated_at   timestamptz,
  deactivated_by   uuid        CONSTRAINT profiles_new_deactivated_by_fkey REFERENCES public.profiles(id) ON DELETE SET NULL,
  welcomed_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid        CONSTRAINT profiles_new_created_by_fkey REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  updated_by       uuid        CONSTRAINT profiles_new_updated_by_fkey REFERENCES public.profiles(id) ON DELETE SET NULL,
  deleted_at       timestamptz,
  deleted_by       uuid        CONSTRAINT profiles_new_deleted_by_fkey REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT profiles_active_state_agrees CHECK (is_active = (deactivated_at IS NULL))
);
COMMENT ON TABLE public.profiles IS 'Only auto_create_profile() inserts here. To close an account use deactivate_user(): a fork that must erase one adds its own function.';
COMMENT ON COLUMN public.profiles.welcomed_at IS 'When the welcome email was first sent. Kept here because email_logs is purged after 180 days.';

CREATE UNIQUE INDEX profiles_public_id_key ON public.profiles (public_id);
CREATE INDEX idx_profiles_email ON public.profiles (email);
CREATE INDEX idx_profiles_email_trgm ON public.profiles USING gin (public.immutable_unaccent(email) extensions.gin_trgm_ops);
CREATE INDEX idx_profiles_first_name_trgm ON public.profiles USING gin (public.immutable_unaccent(first_name) extensions.gin_trgm_ops);
CREATE INDEX idx_profiles_last_name_trgm ON public.profiles USING gin (public.immutable_unaccent(last_name) extensions.gin_trgm_ops);

CREATE TABLE identity_private.issuers (
  key    text PRIMARY KEY,
  issuer text UNIQUE,
  CHECK (issuer IS NOT NULL OR key = 'supabase')
);
ALTER TABLE identity_private.issuers ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_private.issuers FORCE ROW LEVEL SECURITY;

INSERT INTO identity_private.issuers (key) VALUES ('supabase');

CREATE TABLE identity_private.logins (
  issuer_key         text        NOT NULL REFERENCES identity_private.issuers(key) ON DELETE RESTRICT,
  subject            text        NOT NULL CHECK (length(subject) BETWEEN 1 AND 255 AND subject = btrim(subject)),
  user_id            uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  migration_evidence text        UNIQUE CHECK (length(btrim(migration_evidence)) BETWEEN 1 AND 255),
  linked_at          timestamptz NOT NULL DEFAULT now(),
  linked_by          name,
  retired_at         timestamptz,
  PRIMARY KEY (issuer_key, subject),
  CHECK (user_id IS NOT NULL OR retired_at IS NOT NULL)
);
COMMENT ON TABLE identity_private.logins IS 'Provider login bindings for the permanent profile UUID. A retired pair remains reserved even after erasure of its app account. Migration evidence is an opaque reference to an externally reviewed correspondence.';

CREATE UNIQUE INDEX logins_one_active_per_issuer ON identity_private.logins (user_id, issuer_key) WHERE retired_at IS NULL;
CREATE INDEX logins_user_idx ON identity_private.logins (user_id);

ALTER TABLE identity_private.logins ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_private.logins FORCE ROW LEVEL SECURITY;

CREATE FUNCTION identity_private.user_for_supabase_subject(p_subject uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT user_id FROM identity_private.logins
  WHERE issuer_key = 'supabase' AND subject = p_subject::text AND retired_at IS NULL
$$;

CREATE FUNCTION identity_private.supabase_subject(p_user_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id
  FROM identity_private.logins l JOIN auth.users u ON u.id = CASE
    WHEN l.issuer_key = 'supabase' THEN l.subject::uuid END
  WHERE l.issuer_key = 'supabase' AND l.user_id = p_user_id AND l.retired_at IS NULL
    AND u.deleted_at IS NULL
$$;

CREATE FUNCTION identity_private.usable_supabase_subject(p_user_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id FROM auth.users u
  WHERE u.id = identity_private.supabase_subject(p_user_id)
    AND u.confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
$$;

CREATE FUNCTION identity_private.session_actor(p_include_inactive boolean)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH token AS (SELECT auth.jwt() AS claims),
  verified_context AS (
    SELECT i.key, token.claims->>'sub' AS subject,
           CASE WHEN pg_input_is_valid(token.claims->>'session_id', 'uuid')
                THEN (token.claims->>'session_id')::uuid END AS session_id
    FROM token
    JOIN identity_private.issuers i ON i.issuer = token.claims->>'iss' AND i.key = 'supabase'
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
  JOIN identity_private.logins l ON l.issuer_key = vc.key AND l.subject = vc.subject
  JOIN public.profiles p ON p.id = l.user_id
  WHERE s.oauth_client_id IS NULL
    AND (s.not_after IS NULL OR s.not_after > now())
    AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until <= now())
    AND l.retired_at IS NULL AND p.deleted_at IS NULL
    AND (p_include_inactive OR p.is_active)
$$;

CREATE FUNCTION public.get_my_actor_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT identity_private.session_actor(false)
$$;
GRANT EXECUTE ON FUNCTION public.get_my_actor_id() TO authenticated, service_role;

CREATE FUNCTION public.require_active_user()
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

CREATE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT public.get_my_actor_id()) AND is_active AND deleted_at IS NULL
  )
$$;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated, service_role;

CREATE FUNCTION public.is_active_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id AND app_role = 'admin' AND is_active AND deleted_at IS NULL
  )
$$;

CREATE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.is_active_admin(public.get_my_actor_id())
$$;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

CREATE FUNCTION public.only_unlinks_deleted_users(p_old jsonb, p_new jsonb, p_columns text[])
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

CREATE FUNCTION public.protect_profile_fields()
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
BEGIN
  IF pg_catalog.current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF public.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW),
       ARRAY['created_by', 'updated_by', 'deactivated_by', 'deleted_by']
     ) THEN
    RETURN NEW;
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email
     AND NOT ('email' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change email via direct update'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.app_role IS DISTINCT FROM OLD.app_role
     AND NOT ('app_role' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change app_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active
     AND NOT ('is_active' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change is_active'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at
     AND NOT ('deactivated_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deactivated_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_by IS DISTINCT FROM OLD.deactivated_by
     AND NOT ('deactivated_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deactivated_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     AND NOT ('deleted_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deleted_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_by IS DISTINCT FROM OLD.deleted_by
     AND NOT ('deleted_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deleted_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at
     AND NOT ('created_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change created_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by
     AND NOT ('created_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change created_by'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.protect_profile_fields() IS 'Refuses to change a protected column, except for service_role. A function that owns one names it in app.bypass_columns just for its update. A new protected column needs an IF block here, or any function can change it by mistake, and its name in app.bypass_columns in each function that writes it, or that function fails with 42501.';
GRANT EXECUTE ON FUNCTION public.protect_profile_fields() TO service_role;

CREATE FUNCTION identity_private.retire_account_logins()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE identity_private.logins SET retired_at = now()
  WHERE user_id = OLD.id AND retired_at IS NULL;
  IF TG_OP = 'UPDATE' THEN RETURN NEW; END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER enforce_public_id BEFORE UPDATE ON public.profiles
  FOR EACH ROW WHEN (NEW.public_id IS DISTINCT FROM OLD.public_id) EXECUTE FUNCTION identity_private.enforce_public_id();
CREATE TRIGGER protect_profile_fields BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();
CREATE TRIGGER retire_account_logins BEFORE DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION identity_private.retire_account_logins();
CREATE TRIGGER retire_closed_account_logins BEFORE UPDATE OF deleted_at ON public.profiles
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION identity_private.retire_account_logins();
CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_audit_user();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT public.get_my_actor_id()) AND deleted_at IS NULL);
CREATE POLICY profiles_select_auth_admin ON public.profiles FOR SELECT TO supabase_auth_admin
  USING (true);
GRANT SELECT ON public.profiles TO authenticated, supabase_auth_admin;
GRANT ALL ON public.profiles TO service_role;

CREATE FUNCTION public.auto_create_profile()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF identity_private.user_for_supabase_subject(NEW.id) IS NOT NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, email, first_name, last_name, app_role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''),
    'standard',
    NEW.id,
    NEW.id
  );

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'auto_create_profile failed: user_id=% sqlstate=%', NEW.id, SQLSTATE;
  RAISE EXCEPTION 'Could not create the profile' USING ERRCODE = SQLSTATE;
END;
$$;
COMMENT ON FUNCTION public.auto_create_profile() IS 'Creates the Profile of a new account. The Organization comes later, from open_my_organization() on the first visit, so a person who was invited does not get an extra one.';
GRANT EXECUTE ON FUNCTION public.auto_create_profile() TO service_role;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.auto_create_profile();

CREATE FUNCTION identity_private.remember_signup()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF identity_private.user_for_supabase_subject(NEW.id) IS NOT NULL THEN
    RETURN NEW;
  END IF;
  INSERT INTO identity_private.logins (issuer_key, subject, user_id)
  VALUES ('supabase', NEW.id::text, NEW.id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_binding AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION identity_private.remember_signup();

CREATE FUNCTION identity_private.retire_supabase_login()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE identity_private.logins
     SET retired_at = now()
   WHERE issuer_key = 'supabase' AND subject = OLD.id::text AND retired_at IS NULL;
  IF TG_OP = 'UPDATE' THEN RETURN NEW; END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER on_auth_user_retire_binding BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION identity_private.retire_supabase_login();
CREATE TRIGGER on_auth_user_soft_retire_binding BEFORE UPDATE OF deleted_at ON auth.users
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION identity_private.retire_supabase_login();

CREATE FUNCTION public.sync_profile_email()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.set_config('app.bypass_columns', 'email', true);

  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = identity_private.user_for_supabase_subject(NEW.id)
    AND email IS DISTINCT FROM NEW.email;

  PERFORM pg_catalog.set_config('app.bypass_columns', '', true);

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_email_changed AFTER UPDATE OF email ON auth.users
  FOR EACH ROW WHEN (OLD.email IS DISTINCT FROM NEW.email AND NEW.email IS NOT NULL) EXECUTE FUNCTION public.sync_profile_email();

CREATE FUNCTION public.clear_unproved_password()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.encrypted_password := NULL;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.clear_unproved_password() IS 'Clears the stored password in the statement that proves the email, when a confirmation or an invitation was sent before: only the person who proved the address chooses the password. Supabase Auth accepts a first password without asking for a current one. An account created already confirmed keeps its password.';

CREATE TRIGGER on_auth_user_email_proved BEFORE UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW WHEN (
    OLD.email_confirmed_at IS NULL
    AND NEW.email_confirmed_at IS NOT NULL
    AND (OLD.confirmation_sent_at IS NOT NULL OR OLD.invited_at IS NOT NULL)
    AND NEW.encrypted_password <> ''
  ) EXECUTE FUNCTION public.clear_unproved_password();

CREATE FUNCTION identity_private.set_supabase_issuer(p_issuer text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF p_issuer IS NULL OR p_issuer !~ '^https?://[^/?#[:space:]]+/auth/v1$' THEN
    RAISE EXCEPTION 'Expected the exact Supabase Auth token issuer' USING ERRCODE = '22023';
  END IF;

  UPDATE identity_private.issuers SET issuer = p_issuer
  WHERE key = 'supabase' AND issuer IS NULL;
  IF NOT EXISTS (
    SELECT 1 FROM identity_private.issuers WHERE key = 'supabase' AND issuer = p_issuer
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

  IF NOT EXISTS (SELECT 1 FROM identity_private.issuers WHERE key = 'supabase' AND issuer = v_claims->>'iss') THEN
    PERFORM identity_private.set_supabase_issuer(v_claims->>'iss');
  END IF;

  SELECT p.app_role INTO v_role FROM public.profiles p
  WHERE p.id = identity_private.user_for_supabase_subject((event->>'user_id')::uuid)
    AND p.is_active AND p.deleted_at IS NULL;

  RETURN jsonb_set(event, '{claims,app_role}', to_jsonb(coalesce(v_role, 'standard')));
END;
$$;
COMMENT ON FUNCTION public.custom_access_token_hook(jsonb) IS 'Supabase Auth alone may call this hook. It can register its exact issuer once for fresh local installs. The role claim remains a navigation hint.';
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;

CREATE FUNCTION identity_private.bind_verified_login(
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
  SELECT key INTO STRICT v_key FROM identity_private.issuers WHERE issuer = p_issuer;
  IF p_migration_evidence IS NULL OR p_migration_evidence <> btrim(p_migration_evidence)
     OR length(p_migration_evidence) NOT BETWEEN 1 AND 255
     OR (v_key = 'supabase' AND NOT coalesce(pg_input_is_valid(p_subject, 'uuid'), false)) THEN
    RAISE EXCEPTION 'Verified migration correspondence required' USING ERRCODE = '22023';
  END IF;

  IF v_key = 'supabase' AND p_subject IS DISTINCT FROM (p_subject::uuid)::text THEN
    RAISE EXCEPTION 'Expected a canonical Supabase subject' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.profiles
  WHERE id = p_user_id AND is_active AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account is not active' USING ERRCODE = '42501';
  END IF;

  INSERT INTO identity_private.logins (issuer_key, subject, user_id, migration_evidence, linked_by)
  VALUES (v_key, p_subject, p_user_id, p_migration_evidence, session_user)
  ON CONFLICT DO NOTHING;

  SELECT user_id INTO v_bound_user
  FROM identity_private.logins
  WHERE issuer_key = v_key AND subject = p_subject AND user_id = p_user_id
    AND migration_evidence = p_migration_evidence AND linked_by = session_user
    AND retired_at IS NULL;

  IF v_bound_user IS NULL THEN
    RAISE EXCEPTION 'Login or migration evidence is already associated' USING ERRCODE = '23505';
  END IF;
  RETURN v_bound_user;
END;
$$;
COMMENT ON FUNCTION identity_private.bind_verified_login(text, text, uuid, text) IS 'Database operator only. The caller must establish the migration authorization and verify the exact issuer, subject and account before calling. Retries are scoped to the same approved pair and target.';

CREATE FUNCTION public.get_supabase_login_subject(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role();
  RETURN identity_private.supabase_subject(p_user_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_supabase_login_subject(uuid) TO service_role;

CREATE FUNCTION public.get_my_profile()
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_result json;
  v_user_id uuid := identity_private.session_actor(true);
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
    'deactivated_at',          p.deactivated_at,
    'created_at',              p.created_at,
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
COMMENT ON FUNCTION public.get_my_profile() IS 'A session that is still valid can read its own deactivated Profile, so that the sign-in screen can say why it stops there.';
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated, service_role;

CREATE FUNCTION public.assert_profile_fields(p_first_name text, p_last_name text, p_avatar_url text)
RETURNS void
LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
BEGIN
  IF length(p_first_name) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'first_name must be between 2 and 100 characters' USING ERRCODE = '22023';
  END IF;

  IF length(p_last_name) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'last_name must be between 2 and 100 characters' USING ERRCODE = '22023';
  END IF;

  IF length(p_avatar_url) > 2048 OR p_avatar_url !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$' THEN
    RAISE EXCEPTION 'avatar_url must be a path in the avatars bucket, such as <user id>/photo.webp'
      USING ERRCODE = '22023';
  END IF;
END;
$$;
COMMENT ON FUNCTION public.assert_profile_fields(text, text, text) IS 'The rules for the name and photo of a Profile, for the functions that edit one. NULL means the field was not sent.';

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
  v_result     json;
BEGIN
  v_uid := public.require_active_user();

  p_first_name       := TRIM(p_first_name);
  p_last_name        := TRIM(p_last_name);
  p_theme_preference := NULLIF(TRIM(p_theme_preference), '');

  PERFORM public.assert_profile_fields(p_first_name, p_last_name, p_avatar_url);

  IF p_theme_preference IS NOT NULL AND p_theme_preference NOT IN ('light', 'dark', 'system') THEN
    RAISE EXCEPTION 'theme_preference must be one of: light, dark, system'
      USING ERRCODE = '22023';
  END IF;

  SELECT updated_at INTO v_updated_at
  FROM public.profiles
  WHERE id = v_uid AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;
  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_updated_at)::text;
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
    theme_preference = CASE
      WHEN p_theme_preference IS NOT NULL THEN p_theme_preference
      ELSE theme_preference
    END,
    updated_at = now(),
    updated_by = v_uid
  WHERE id = v_uid
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',                      id,
    'email',                   email,
    'first_name',              first_name,
    'last_name',               last_name,
    'avatar_url',              avatar_url,
    'theme_preference',        theme_preference,
    'app_role',                app_role,
    'is_active',               is_active,
    'deactivated_at',          deactivated_at,
    'created_at',              created_at,
    'updated_at',              updated_at
  ) INTO v_result;

  RETURN v_result;
END;
$$;
COMMENT ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, boolean) IS 'Updates the caller''s own profile. It raises 40001 when the profile changed after the caller loaded it.';
GRANT EXECUTE ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, boolean) TO authenticated, service_role;

CREATE TABLE public.user_activity (
  user_id        uuid        PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_active_at timestamptz NOT NULL DEFAULT now()
) WITH (fillfactor = 80);
COMMENT ON TABLE public.user_activity IS 'No audit fields and no secondary index on purpose: with a fillfactor of 80 each update stays in its page, and an index on last_active_at would prevent that.';

ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity FORCE ROW LEVEL SECURITY;
CREATE POLICY user_activity_admin_read ON public.user_activity FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
GRANT SELECT ON public.user_activity TO authenticated;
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
GRANT EXECUTE ON FUNCTION public.touch_user_activity() TO authenticated, service_role;
