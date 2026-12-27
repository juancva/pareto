BEGIN;

CREATE SCHEMA identity_private;
REVOKE ALL ON SCHEMA identity_private FROM PUBLIC, anon, authenticated, service_role, supabase_auth_admin;

CREATE TABLE identity_private.issuers (
  key text PRIMARY KEY,
  issuer text UNIQUE,
  CHECK (issuer IS NOT NULL OR key = 'supabase')
);
ALTER TABLE identity_private.issuers ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_private.issuers FORCE ROW LEVEL SECURITY;
INSERT INTO identity_private.issuers (key) VALUES ('supabase');

CREATE TABLE identity_private.logins (
  issuer_key text NOT NULL REFERENCES identity_private.issuers(key) ON DELETE RESTRICT,
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 255 AND subject = btrim(subject)),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  migration_evidence text UNIQUE CHECK (length(btrim(migration_evidence)) BETWEEN 1 AND 255),
  linked_at timestamptz NOT NULL DEFAULT now(),
  retired_at timestamptz,
  PRIMARY KEY (issuer_key, subject),
  CHECK (user_id IS NOT NULL OR retired_at IS NOT NULL)
);
ALTER TABLE identity_private.logins ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_private.logins FORCE ROW LEVEL SECURITY;

CREATE INDEX logins_user_idx ON identity_private.logins (user_id);
CREATE UNIQUE INDEX logins_one_active_per_issuer
  ON identity_private.logins (user_id, issuer_key) WHERE retired_at IS NULL;

COMMENT ON TABLE identity_private.logins IS
  'Provider login bindings for the permanent profile UUID. A retired pair remains reserved even after erasure of its app account. Migration evidence is an opaque reference to an externally reviewed correspondence.';

LOCK TABLE auth.users IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO identity_private.logins (issuer_key, subject, user_id, retired_at)
SELECT 'supabase', u.id::text, p.id, COALESCE(u.deleted_at, p.deleted_at)
FROM auth.users u JOIN public.profiles p ON p.id = u.id;

CREATE FUNCTION identity_private.remember_signup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO identity_private.logins (issuer_key, subject, user_id)
  VALUES ('supabase', NEW.id::text, NEW.id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION identity_private.remember_signup() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER on_auth_user_created_binding
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION identity_private.remember_signup();

CREATE FUNCTION identity_private.retire_supabase_login() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE identity_private.logins
     SET retired_at = now()
   WHERE issuer_key = 'supabase' AND subject = OLD.id::text AND retired_at IS NULL;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION identity_private.retire_supabase_login() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER on_auth_user_retire_binding
  BEFORE DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION identity_private.retire_supabase_login();

CREATE FUNCTION identity_private.retire_account_logins() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE identity_private.logins SET retired_at = now()
  WHERE user_id = OLD.id AND retired_at IS NULL;
  IF TG_OP = 'UPDATE' THEN RETURN NEW; END IF;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION identity_private.retire_account_logins() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER retire_account_logins
  BEFORE DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION identity_private.retire_account_logins();

CREATE TRIGGER retire_closed_account_logins
  BEFORE UPDATE OF deleted_at ON public.profiles FOR EACH ROW
  WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION identity_private.retire_account_logins();

CREATE FUNCTION identity_private.set_supabase_issuer(p_issuer text) RETURNS void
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
REVOKE ALL ON FUNCTION identity_private.set_supabase_issuer(text) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION identity_private.user_for_supabase_subject(p_subject uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT user_id FROM identity_private.logins
  WHERE issuer_key = 'supabase' AND subject = p_subject::text AND retired_at IS NULL
$$;
REVOKE ALL ON FUNCTION identity_private.user_for_supabase_subject(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION identity_private.supabase_subject(p_user_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id
  FROM identity_private.logins l JOIN auth.users u ON u.id = CASE
    WHEN l.issuer_key = 'supabase' THEN l.subject::uuid END
  WHERE l.issuer_key = 'supabase' AND l.user_id = p_user_id AND l.retired_at IS NULL
    AND u.deleted_at IS NULL
$$;
REVOKE ALL ON FUNCTION identity_private.supabase_subject(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- replaces custom_access_token_hook from 20260612024829_resquash_hardening_token_hook.sql
CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb) RETURNS jsonb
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
REVOKE ALL ON FUNCTION public.custom_access_token_hook(jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;

COMMENT ON FUNCTION public.custom_access_token_hook(jsonb) IS
  'Supabase Auth alone may call this hook. It can register its exact issuer once for fresh local installs. The role claim remains a navigation hint.';

COMMIT;
