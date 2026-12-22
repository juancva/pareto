CREATE FUNCTION public.sync_profile_email() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  PERFORM pg_catalog.set_config('app.bypass_columns', 'email', true);

  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = NEW.id
    AND email IS DISTINCT FROM NEW.email;

  PERFORM pg_catalog.set_config('app.bypass_columns', '', true);

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_profile_email() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER on_auth_user_email_changed
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (OLD.email IS DISTINCT FROM NEW.email AND NEW.email IS NOT NULL)
  EXECUTE FUNCTION public.sync_profile_email();

DO $$
BEGIN
  PERFORM pg_catalog.set_config('app.bypass_columns', 'email', true);

  UPDATE public.profiles p
  SET email = p.id::text
  FROM auth.users u
  WHERE u.id = p.id
    AND u.email IS NOT NULL
    AND p.email IS DISTINCT FROM u.email;

  UPDATE public.profiles p
  SET email = u.email
  FROM auth.users u
  WHERE u.id = p.id
    AND u.email IS NOT NULL
    AND p.email IS DISTINCT FROM u.email;

  PERFORM pg_catalog.set_config('app.bypass_columns', '', true);
END $$;
