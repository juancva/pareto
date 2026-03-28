-- ============================================================
-- User Consents: append-only consent log (GDPR Article 7)
-- Tracks user acceptance of terms of service and privacy policy.
-- Risk: SAFE (additive: new table, RLS policies, and RPC functions)
-- ============================================================

-- ============================================================
-- 1. Table: user_consents
-- ============================================================
CREATE TABLE public.user_consents (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_type    text        NOT NULL CHECK (document_type IN ('terms_of_service', 'privacy_policy')),
  document_version text        NOT NULL,
  accepted         boolean     NOT NULL DEFAULT true,
  ip_address       inet,
  user_agent       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid        REFERENCES auth.users(id)
);

COMMENT ON TABLE public.user_consents IS
  'Append-only consent log for legal document acceptance. No UPDATE or DELETE policies (GDPR Article 7 compliance).';

-- ============================================================
-- 2. Indexes
-- ============================================================
CREATE INDEX idx_user_consents_user_id ON public.user_consents(user_id);
CREATE INDEX idx_user_consents_lookup ON public.user_consents(user_id, document_type, created_at DESC);

-- ============================================================
-- 3. RLS: append-only (no UPDATE, no DELETE)
-- ============================================================
ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_read_own_consents" ON public.user_consents
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "users_insert_own_consents" ON public.user_consents
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- 4. record_consent() — inserts a consent record for the current user
-- Consumer: app/(auth)/actions.ts (Server Action)
-- ============================================================
CREATE OR REPLACE FUNCTION public.record_consent(
  p_document_type    text,
  p_document_version text,
  p_ip_address       inet    DEFAULT NULL,
  p_user_agent       text    DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  -- Validate authentication
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Validate document_type
  IF p_document_type NOT IN ('terms_of_service', 'privacy_policy') THEN
    RAISE EXCEPTION 'Invalid document_type: must be terms_of_service or privacy_policy'
      USING ERRCODE = '22023';
  END IF;

  -- Validate document_version is not empty
  IF p_document_version IS NULL OR length(trim(p_document_version)) = 0 THEN
    RAISE EXCEPTION 'document_version must not be empty'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_consents (user_id, document_type, document_version, ip_address, user_agent, created_by)
  VALUES ((SELECT auth.uid()), p_document_type, p_document_version, p_ip_address, p_user_agent, (SELECT auth.uid()));
END;
$$;

COMMENT ON FUNCTION public.record_consent(text, text, inet, text) IS
  'Records user consent for a legal document. Append-only. Consumer: app/(auth)/actions.ts';

GRANT EXECUTE ON FUNCTION public.record_consent(text, text, inet, text) TO authenticated;

-- ============================================================
-- 5. check_user_consent() — checks if current user accepted a document version
-- Consumer: frontend consent checks
-- ============================================================
CREATE OR REPLACE FUNCTION public.check_user_consent(
  p_document_type    text,
  p_document_version text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  -- Validate authentication
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_consents
    WHERE user_id = (SELECT auth.uid())
      AND document_type = p_document_type
      AND document_version = p_document_version
      AND accepted = true
  );
END;
$$;

COMMENT ON FUNCTION public.check_user_consent(text, text) IS
  'Returns true if the current user has accepted the specified document type and version. Consumer: frontend consent checks.';

GRANT EXECUTE ON FUNCTION public.check_user_consent(text, text) TO authenticated;

-- ============================================================
-- Rollback
-- ============================================================
-- DROP FUNCTION IF EXISTS public.check_user_consent(text, text);
-- DROP FUNCTION IF EXISTS public.record_consent(text, text, inet, text);
-- DROP TABLE IF EXISTS public.user_consents;
