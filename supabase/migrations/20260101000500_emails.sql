CREATE TABLE public.email_logs (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  to_email      text        NOT NULL,
  subject       text        NOT NULL,
  template      text        NOT NULL,
  provider_id   text,
  status        text        NOT NULL DEFAULT 'sent'
                            CHECK (status IN ('sent', 'delivered', 'opened', 'bounced', 'failed', 'complained', 'delivery_delayed')),
  error_message text,
  metadata      jsonb       DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now(),
  delivered_at  timestamptz,
  opened_at     timestamptz
);

CREATE UNIQUE INDEX email_logs_welcome_per_user ON public.email_logs (user_id, template) WHERE template = 'welcome' AND user_id IS NOT NULL;
CREATE INDEX idx_email_logs_provider_id ON public.email_logs (provider_id) WHERE provider_id IS NOT NULL;
CREATE INDEX idx_email_logs_template_status ON public.email_logs (template, status);
CREATE INDEX idx_email_logs_user_template ON public.email_logs (user_id, template);

CREATE TRIGGER append_only_email_logs BEFORE DELETE OR UPDATE ON public.email_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY email_logs_select_admin ON public.email_logs FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
GRANT SELECT ON public.email_logs TO authenticated;
GRANT ALL ON public.email_logs TO service_role;
GRANT ALL ON SEQUENCE public.email_logs_id_seq TO service_role;

CREATE FUNCTION public.log_email(
  p_to_email text,
  p_subject text,
  p_template text,
  p_provider_id text DEFAULT NULL,
  p_status text DEFAULT 'sent',
  p_error_message text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}',
  p_user_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_logs (to_email, subject, template, provider_id, status, error_message, metadata, user_id)
  VALUES (p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata, p_user_id);

  IF p_template = 'welcome' THEN
    UPDATE public.profiles SET welcomed_at = pg_catalog.now() WHERE id = p_user_id AND welcomed_at IS NULL;
  END IF;
END;
$$;
COMMENT ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) IS 'A second welcome email for the same user raises 23505 through the index email_logs_welcome_per_user, and the caller takes it as already sent. The first one also sets profiles.welcomed_at.';
GRANT EXECUTE ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) TO service_role;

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
COMMENT ON FUNCTION public.has_welcome_email(uuid) IS 'True if the welcome email was already sent to this user. send-welcome-email asks before sending; the unique index email_logs_welcome_per_user and the idempotency key of Resend handle two requests at once.';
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
  payload     jsonb       NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.email_events IS 'Delivery events from the Resend webhook. What happened to an email after it was sent is here and not in email_logs, which is append-only.';
COMMENT ON COLUMN public.email_events.payload IS 'Always empty. The event of the provider can carry links and personal data, and the product uses only the email id, the type and the time, which have their own columns.';

CREATE INDEX idx_email_events_email_id ON public.email_events (email_id);

CREATE TRIGGER append_only_email_events BEFORE DELETE OR UPDATE ON public.email_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_events FORCE ROW LEVEL SECURITY;
CREATE POLICY email_events_select_admin ON public.email_events FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
GRANT SELECT ON public.email_events TO authenticated;
GRANT ALL ON public.email_events TO service_role;
GRANT ALL ON SEQUENCE public.email_events_id_seq TO service_role;

CREATE FUNCTION public.record_email_event(
  p_svix_id text,
  p_email_id text,
  p_event_type text,
  p_occurred_at timestamptz,
  p_payload jsonb DEFAULT '{}'
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_events (svix_id, email_id, event_type, occurred_at, payload)
  VALUES (p_svix_id, p_email_id, p_event_type, p_occurred_at, p_payload)
  ON CONFLICT (svix_id) DO NOTHING;

  RETURN FOUND;
END;
$$;
COMMENT ON FUNCTION public.record_email_event(text, text, text, timestamptz, jsonb) IS 'Returns false for an event that is already recorded, because Resend can send the same webhook more than once.';
GRANT EXECUTE ON FUNCTION public.record_email_event(text, text, text, timestamptz, jsonb) TO service_role;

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

CREATE TABLE public.sign_up_codes (
  token_hash      text        PRIMARY KEY,
  address_hash    bytea       NOT NULL,
  code            text        NOT NULL,
  failed_attempts integer     NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.sign_up_codes IS 'The six digits emailed for a sign-up. A row counts toward the limit of its address for an hour and leaves with the next code after that. token_hash is the token that Supabase Auth keeps for the same email in auth.one_time_tokens. It has no foreign key, because the code is stored before Auth commits the new user. The code is not hashed, because token_hash alone already opens the account: the protection is that no client role can read this table. Only create_sign_up_code and redeem_sign_up_code use it.';

CREATE INDEX sign_up_codes_address_hash_idx ON public.sign_up_codes (address_hash);

ALTER TABLE public.sign_up_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sign_up_codes FORCE ROW LEVEL SECURITY;

CREATE FUNCTION public.create_sign_up_code(p_email text, p_token_hash text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_codes_per_hour constant integer := 5;
  v_address_hash   bytea := sha256(convert_to(lower(p_email), 'UTF8'));
  v_code           text;
BEGIN
  PERFORM public.assert_internal_role();
  PERFORM pg_advisory_xact_lock(hashtextextended(encode(v_address_hash, 'hex'), 0));

  DELETE FROM public.sign_up_codes WHERE created_at < now() - interval '1 hour';

  IF (
    SELECT count(*) FROM public.sign_up_codes
    WHERE address_hash = v_address_hash AND token_hash <> p_token_hash
  ) >= c_codes_per_hour THEN
    RAISE EXCEPTION 'Too many sign-up codes for this address' USING ERRCODE = 'SUC01';
  END IF;

  v_code := lpad(
    ((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text,
    6,
    '0'
  );

  INSERT INTO public.sign_up_codes AS sent (token_hash, address_hash, code)
  VALUES (p_token_hash, v_address_hash, v_code)
  ON CONFLICT (token_hash) DO UPDATE SET code = sent.code
  RETURNING sent.code INTO v_code;

  RETURN v_code;
END;
$$;
COMMENT ON FUNCTION public.create_sign_up_code(text, text) IS 'Makes the six digits that send-email-hook puts in the email of a sign-up. Raises SUC01 at the sixth code of an hour for one address. A repeated call with the same token returns the same code, keeps its failed tries and does not count again, because Auth can call the hook twice.';
GRANT EXECUTE ON FUNCTION public.create_sign_up_code(text, text) TO service_role;

CREATE FUNCTION public.redeem_sign_up_code(p_email text, p_code text)
RETURNS TABLE(status text, token_hash text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_tries_per_code constant integer := 3;
  c_lifetime       constant interval := interval '10 minutes';
  v_sent           public.sign_up_codes;
BEGIN
  PERFORM public.assert_internal_role();

  SELECT sent.* INTO v_sent
  FROM public.sign_up_codes sent
  JOIN auth.one_time_tokens pending
    ON pending.token_hash = sent.token_hash AND pending.token_type = 'confirmation_token'
  WHERE sent.address_hash = sha256(convert_to(lower(p_email), 'UTF8'))
    AND sent.created_at > now() - c_lifetime
  FOR UPDATE OF sent;

  IF v_sent.token_hash IS NULL THEN
    RETURN QUERY SELECT 'wrong_code', NULL::text;
    RETURN;
  END IF;

  IF v_sent.failed_attempts >= c_tries_per_code THEN
    RETURN QUERY SELECT 'code_used_up', NULL::text;
    RETURN;
  END IF;

  IF v_sent.code = p_code THEN
    RETURN QUERY SELECT 'ok', v_sent.token_hash;
    RETURN;
  END IF;

  UPDATE public.sign_up_codes sent
  SET failed_attempts = sent.failed_attempts + 1
  WHERE sent.token_hash = v_sent.token_hash;

  RETURN QUERY SELECT
    CASE WHEN v_sent.failed_attempts + 1 >= c_tries_per_code THEN 'code_used_up' ELSE 'wrong_code' END,
    NULL::text;
END;
$$;
COMMENT ON FUNCTION public.redeem_sign_up_code(text, text) IS 'Trades the emailed code of a sign-up for the token that Supabase Auth accepts. A code dies at its third wrong try or after 10 minutes. The answer is a status and never an error, because an error would undo the count. Only the Edge Function redeem-sign-up-code calls it: whoever calls a function through the REST API can also filter or cast its answer, make that fail and undo the count. A correct code can be sent again until Auth spends the token, so a lost answer does not lose the sign-up.';
GRANT EXECUTE ON FUNCTION public.redeem_sign_up_code(text, text) TO service_role;
