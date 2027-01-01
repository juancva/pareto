CREATE FUNCTION public.mark_welcome_sent(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_internal_role();

  UPDATE public.profiles SET welcomed_at = now() WHERE id = p_user_id AND welcomed_at IS NULL;
END;
$$;
GRANT EXECUTE ON FUNCTION public.mark_welcome_sent(uuid) TO service_role;

CREATE FUNCTION public.has_welcome_email(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_internal_role();

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id AND welcomed_at IS NOT NULL
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.has_welcome_email(uuid) TO service_role;
