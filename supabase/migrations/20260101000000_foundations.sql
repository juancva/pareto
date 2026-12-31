CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;
DROP EXTENSION IF EXISTS pg_graphql;

CREATE SCHEMA private;
GRANT USAGE ON SCHEMA private TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

CREATE FUNCTION private.assert_internal_role(p_allow_direct boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_role text;
BEGIN
  v_role := current_setting('role', true);

  IF p_allow_direct AND v_role = 'none' THEN
    RETURN;
  END IF;

  IF v_role IS NULL
     OR v_role NOT IN ('service_role', 'supabase_admin', 'postgres') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE FUNCTION private.new_public_id(p_type text)
RETURNS text
LANGUAGE sql SET search_path = ''
AS $$
  SELECT p_type || '_' || string_agg(
    substr(
      '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
      (('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 58)::int + 1,
      1
    ),
    ''
  )
  FROM generate_series(1, 16);
$$;
GRANT EXECUTE ON FUNCTION private.new_public_id(text) TO service_role;

CREATE FUNCTION private.enforce_public_id()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'A public ID never changes' USING ERRCODE = '42501';
END;
$$;

CREATE FUNCTION private.immutable_unaccent(text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path = ''
AS $$
  SELECT extensions.unaccent($1)
$$;
GRANT EXECUTE ON FUNCTION private.immutable_unaccent(text) TO service_role;

CREATE FUNCTION private.search_pattern(p_search text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
BEGIN
  IF length(p_search) > 200 THEN
    RAISE EXCEPTION 'A search takes at most 200 characters' USING ERRCODE = '22023';
  END IF;

  RETURN '%' || replace(replace(replace(
    NULLIF(private.immutable_unaccent(TRIM(p_search)), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
END;
$$;

CREATE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE FUNCTION private.set_audit_user()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = COALESCE(NEW.created_by, (SELECT public.get_my_actor_id()));
    NEW.updated_by = COALESCE(NEW.updated_by, (SELECT public.get_my_actor_id()));
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_by = COALESCE((SELECT public.get_my_actor_id()), NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$;
