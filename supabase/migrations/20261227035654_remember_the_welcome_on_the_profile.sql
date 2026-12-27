ALTER TABLE public.profiles ADD COLUMN welcomed_at timestamp with time zone;

COMMENT ON COLUMN public.profiles.welcomed_at IS 'When the welcome email was first sent. Kept here because email_logs is purged after 180 days.';

ALTER TABLE public.profiles DISABLE TRIGGER set_updated_at;
ALTER TABLE public.profiles DISABLE TRIGGER broadcast_profile_update;
UPDATE public.profiles p
SET welcomed_at = l.created_at
FROM public.email_logs l
WHERE l.user_id = p.id AND l.template = 'welcome';
ALTER TABLE public.profiles ENABLE TRIGGER set_updated_at;
ALTER TABLE public.profiles ENABLE TRIGGER broadcast_profile_update;

-- replaces log_email from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.log_email(p_to_email text, p_subject text, p_template text, p_provider_id text DEFAULT NULL::text, p_status text DEFAULT 'sent'::text, p_error_message text DEFAULT NULL::text, p_metadata jsonb DEFAULT '{}'::jsonb, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_logs (to_email, subject, template, provider_id, status, error_message, metadata, user_id)
  VALUES (p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata, p_user_id);

  IF p_template = 'welcome' THEN
    UPDATE public.profiles SET welcomed_at = pg_catalog.now() WHERE id = p_user_id AND welcomed_at IS NULL;
  END IF;
END;
$function$;

COMMENT ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) IS 'Inserts an email log entry. SECURITY DEFINER bypasses RLS. Role gate via public.assert_internal_role(p_allow_direct => true). p_user_id (trailing, optional) links the email to a user. For welcome emails the partial unique index email_logs_welcome_per_user makes a duplicate insert raise 23505, which the caller catches as "already sent". For the welcome template it also sets profiles.welcomed_at, once.';

-- replaces has_welcome_email from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.has_welcome_email(p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id AND welcomed_at IS NOT NULL
  );
END;
$function$;

COMMENT ON FUNCTION public.has_welcome_email(uuid) IS 'True if the welcome email was already sent to this user. send-welcome-email asks before sending; the unique index email_logs_welcome_per_user and the idempotency key of Resend handle two requests at once.';
