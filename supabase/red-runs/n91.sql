CREATE OR REPLACE FUNCTION public.record_auth_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  RETURN NEW;
END;
$$;
