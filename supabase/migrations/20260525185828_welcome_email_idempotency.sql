-- Welcome email idempotency foundation (Task B0).
--
-- Adds a user_id link to email_logs, widens the status CHECK with the Track C
-- 'delivery_delayed' webhook value, and introduces a partial unique index + a
-- pre-check RPC so a given user can only ever be sent ONE welcome email, even
-- under concurrent triggers.
--
-- Design (append-only respecting): email_logs has the append_only_email_logs
-- trigger (enforce_append_only) which RAISEs on ANY UPDATE or DELETE. So the
-- welcome email is recorded ONCE, post-send, with the real provider_id and
-- status='sent'. There is no 'pending' row to update later. Idempotency is a
-- pre-check (has_welcome_email) for the common sequential double-fire, backed by
-- the partial unique index that turns the rare concurrent race into a 23505 the
-- caller catches. The delivery lifecycle (delivered/bounced/...) lives in the
-- future email_events table (Track C), never by mutating email_logs.
--
-- Additive + reversible: every change is a superset of prior behaviour (no data
-- loss). The CHECK adds one value and removes none that any row uses.
--
-- Standards: database/migration-safety, supabase/security-definer-trigger-bypass,
-- supabase/rls-pragmatic (RLS unchanged here).

-- 1. Link each email to the user it concerns (nullable: legacy + system emails
--    have no user). ON DELETE SET NULL preserves the append-only log row when a
--    user is removed.
ALTER TABLE public.email_logs
  ADD COLUMN user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. Lookup index for "has this user received template X?" queries.
CREATE INDEX idx_email_logs_user_template
  ON public.email_logs (user_id, template);

-- 3. Widen the status CHECK. New allowed set is a strict superset of the old
--    one: adds only 'delivery_delayed' (Track C delivery webhook). DROP then ADD
--    is safe because no existing row uses a value that is being removed (none
--    are). 'pending' is intentionally NOT added: nothing writes it. The welcome
--    email is recorded once, post-send, with status='sent'.
ALTER TABLE public.email_logs
  DROP CONSTRAINT email_logs_status_check;

ALTER TABLE public.email_logs
  ADD CONSTRAINT email_logs_status_check
  CHECK (status = ANY (ARRAY[
    'sent'::text,
    'delivered'::text,
    'opened'::text,
    'bounced'::text,
    'failed'::text,
    'complained'::text,
    'delivery_delayed'::text
  ]));

-- 4. Idempotency guard: at most one 'welcome' row per user. Partial so it only
--    constrains welcome emails with a known user; other templates and user-less
--    system emails are unaffected. This index is what catches the rare
--    concurrent race when two post-send inserts hit at once (the loser gets a
--    23505 the Route Handler catches and treats as "already sent").
CREATE UNIQUE INDEX email_logs_welcome_per_user
  ON public.email_logs (user_id, template)
  WHERE template = 'welcome' AND user_id IS NOT NULL;

-- 5. Extend log_email with a trailing p_user_id (DEFAULT NULL) so all existing
--    7-arg callers keep working unchanged (ADR-0080 two-adapters seam). Preserve
--    SECURITY DEFINER, empty search_path, the assert_internal_role gate, owner,
--    and the REVOKE-from-PUBLIC / GRANT-to-service_role grants for the new
--    signature.
--
--    Adding a defaulted trailing param produces a NEW signature, so the old
--    7-arg function would coexist and make 7-arg calls ambiguous ("function is
--    not unique"). Drop the old signature first so the 8-arg version is the
--    single overload; existing 7-arg call sites resolve to it with p_user_id
--    defaulting to NULL.
--
--    This is the RPC the Route Handler calls POST-SEND to record the welcome
--    email: a plain INSERT with status='sent', the real provider_id, and
--    user_id. A duplicate welcome insert for the same user raises 23505 against
--    email_logs_welcome_per_user, which the caller catches.
DROP FUNCTION IF EXISTS public.log_email(text, text, text, text, text, text, jsonb);

CREATE OR REPLACE FUNCTION public.log_email(
  p_to_email text,
  p_subject text,
  p_template text,
  p_provider_id text DEFAULT NULL,
  p_status text DEFAULT 'sent',
  p_error_message text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_user_id uuid DEFAULT NULL
) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_logs (to_email, subject, template, provider_id, status, error_message, metadata, user_id)
  VALUES (p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata, p_user_id);
END;
$$;

ALTER FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) OWNER TO postgres;

COMMENT ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) IS 'Inserts an email log entry. SECURITY DEFINER bypasses RLS. Role gate via public.assert_internal_role(p_allow_direct => true). p_user_id (trailing, optional) links the email to a user. For welcome emails the partial unique index email_logs_welcome_per_user makes a duplicate insert raise 23505, which the caller catches as "already sent".';

REVOKE ALL ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) TO service_role;

-- 6. Pre-check RPC for welcome email idempotency. The Route Handler calls this
--    before sending to short-circuit the common sequential double-fire (two
--    triggers/requests in series). The partial unique index + 23505 catch on
--    the post-send insert handles the rare concurrent race that this read-only
--    pre-check cannot. Same SECURITY DEFINER / empty search_path / role-gate /
--    owner / grant pattern as log_email.
CREATE OR REPLACE FUNCTION public.has_welcome_email(
  p_user_id uuid
) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN EXISTS (
    SELECT 1
    FROM public.email_logs
    WHERE user_id = p_user_id
      AND template = 'welcome'
  );
END;
$$;

ALTER FUNCTION public.has_welcome_email(uuid) OWNER TO postgres;

COMMENT ON FUNCTION public.has_welcome_email(uuid) IS 'Pre-check for welcome email idempotency: true if a welcome email was already logged for this user. The Route Handler calls this before sending to avoid a duplicate send on the common sequential double-fire; the partial unique index + 23505 catch handles the rare concurrent race post-send.';

REVOKE ALL ON FUNCTION public.has_welcome_email(uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_welcome_email(uuid) TO service_role;
