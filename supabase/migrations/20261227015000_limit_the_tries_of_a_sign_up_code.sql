CREATE TABLE public.sign_up_codes (
  token_hash      text PRIMARY KEY,
  address_hash    bytea NOT NULL,
  code            text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sign_up_codes_address_hash_idx ON public.sign_up_codes (address_hash);

ALTER TABLE public.sign_up_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sign_up_codes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sign_up_codes FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.sign_up_codes IS 'The six digits emailed for a sign-up. A row counts toward the limit of its address for an hour and leaves with the next code after that. token_hash is the token that Supabase Auth keeps for the same email in auth.one_time_tokens. It has no foreign key, because the code is stored before Auth commits the new user. The code is not hashed, because token_hash alone already opens the account: the protection is that no client role can read this table. Only create_sign_up_code and redeem_sign_up_code use it (ADR-0146).';

CREATE FUNCTION public.create_sign_up_code(p_email text, p_token_hash text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

COMMENT ON FUNCTION public.create_sign_up_code(text, text) IS 'Makes the six digits that send-email-hook puts in the email of a sign-up. Raises SUC01 at the sixth code of an hour for one address. A repeated call with the same token returns the same code, keeps its failed tries and does not count again, because Auth can call the hook twice.';

REVOKE ALL ON FUNCTION public.create_sign_up_code(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_sign_up_code(text, text) TO service_role;

CREATE FUNCTION public.redeem_sign_up_code(p_email text, p_code text)
 RETURNS TABLE(status text, token_hash text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

COMMENT ON FUNCTION public.redeem_sign_up_code(text, text) IS 'Trades the emailed code of a sign-up for the token that Supabase Auth accepts. A code dies at its third wrong try or after 10 minutes. The answer is a status and never an error, because an error would undo the count. Only the Edge Function redeem-sign-up-code calls it: whoever calls a function through the REST API can also filter or cast its answer, make that fail and undo the count. A correct code can be sent again until Auth spends the token, so a lost answer does not lose the sign-up.';

REVOKE ALL ON FUNCTION public.redeem_sign_up_code(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_sign_up_code(text, text) TO service_role;
