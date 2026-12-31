CREATE TABLE public.sign_up_codes (
  token_hash      text        PRIMARY KEY,
  address_hash    bytea       NOT NULL,
  code            text        NOT NULL,
  failed_attempts integer     NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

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
GRANT EXECUTE ON FUNCTION public.redeem_sign_up_code(text, text) TO service_role;
