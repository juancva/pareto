CREATE TABLE public.email_logs (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  to_email      text        NOT NULL,
  subject       text        NOT NULL,
  template      text        NOT NULL,
  provider_id   text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_email_logs_user_id ON public.email_logs (user_id);

CREATE TRIGGER append_only_email_logs BEFORE DELETE OR UPDATE ON public.email_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY email_logs_select_admin ON public.email_logs FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
GRANT SELECT ON public.email_logs TO authenticated;
GRANT SELECT, INSERT ON public.email_logs TO service_role;

CREATE FUNCTION public.log_email(
  p_to_email text,
  p_subject text,
  p_template text,
  p_provider_id text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_logs (to_email, subject, template, provider_id, user_id)
  VALUES (p_to_email, p_subject, p_template, p_provider_id, p_user_id);

  IF p_template = 'welcome' THEN
    UPDATE public.profiles SET welcomed_at = pg_catalog.now() WHERE id = p_user_id AND welcomed_at IS NULL;
  END IF;
END;
$$;
COMMENT ON FUNCTION public.log_email(text, text, text, text, uuid) IS 'The first welcome email of a user also sets profiles.welcomed_at.';
GRANT EXECUTE ON FUNCTION public.log_email(text, text, text, text, uuid) TO service_role;

CREATE FUNCTION public.has_welcome_email(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id AND welcomed_at IS NOT NULL
  );
END;
$$;
COMMENT ON FUNCTION public.has_welcome_email(uuid) IS 'True if the welcome email was already sent to this user. send-welcome-email asks before sending, and the idempotency key of Resend handles two requests at once.';
GRANT EXECUTE ON FUNCTION public.has_welcome_email(uuid) TO service_role;

CREATE FUNCTION public.purge_email_logs()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.email_logs WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
GRANT EXECUTE ON FUNCTION public.purge_email_logs() TO service_role;

CREATE TABLE public.email_events (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  svix_id     text        NOT NULL UNIQUE,
  email_id    text        NOT NULL,
  event_type  text        NOT NULL
                          CHECK (event_type IN ('sent', 'delivered', 'delivery_delayed', 'opened', 'clicked', 'bounced', 'complained')),
  occurred_at timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.email_events IS 'Delivery events from the Resend webhook. What happened to an email after it was sent is here and not in email_logs, which is append-only. The rest of an event is not kept, because it can carry links and personal data.';

CREATE TRIGGER append_only_email_events BEFORE DELETE OR UPDATE ON public.email_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_events FORCE ROW LEVEL SECURITY;
CREATE POLICY email_events_select_admin ON public.email_events FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
GRANT SELECT ON public.email_events TO authenticated;
GRANT SELECT ON public.email_events TO service_role;

CREATE FUNCTION public.record_email_event(
  p_svix_id text,
  p_email_id text,
  p_event_type text,
  p_occurred_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_events (svix_id, email_id, event_type, occurred_at)
  VALUES (p_svix_id, p_email_id, p_event_type, p_occurred_at)
  ON CONFLICT (svix_id) DO NOTHING;

  RETURN FOUND;
END;
$$;
COMMENT ON FUNCTION public.record_email_event(text, text, text, timestamptz) IS 'Returns false for an event that is already recorded, because Resend can send the same webhook more than once.';
GRANT EXECUTE ON FUNCTION public.record_email_event(text, text, text, timestamptz) TO service_role;

CREATE FUNCTION public.purge_email_events()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.email_events WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
GRANT EXECUTE ON FUNCTION public.purge_email_events() TO service_role;
