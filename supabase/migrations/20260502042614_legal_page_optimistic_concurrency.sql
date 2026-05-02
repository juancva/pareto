-- Wave 2D / C5: Optimistic concurrency for legal page edits.
--
-- Problem: two admins editing the same legal page concurrently produced a
-- last-write-wins outcome (the second save silently overwrote the first).
--
-- Fix: extend public.upsert_legal_page with an optional p_expected_updated_at
-- timestamptz parameter. When the caller passes a non-null value, the RPC
-- compares it against the row's current updated_at; on mismatch it raises
-- SQLSTATE 40001 ('concurrent_modification') so the client can prompt the
-- admin to reload before retrying. When the caller omits the parameter
-- (DEFAULT NULL), behavior is identical to the previous 4-arg signature,
-- preserving backward compatibility for any caller that has not been updated.
--
-- Postgres does not allow CREATE OR REPLACE to change a function's argument
-- list, so we DROP the old signature first and then CREATE the new one.
-- Existing GRANTs are tied to the old signature and disappear with the DROP,
-- so we re-issue them at the bottom of this migration.
--
-- Rollback: drop the 5-arg signature and re-create the original 4-arg
-- function (without the concurrency check), re-issuing the same grants.

-- Step 1: drop the old 4-arg signature.
DROP FUNCTION IF EXISTS public.upsert_legal_page(text, text, text, boolean);

-- Step 2: create the new 5-arg signature with optimistic concurrency.
CREATE OR REPLACE FUNCTION public.upsert_legal_page(
  p_slug text,
  p_title text,
  p_content_html text,
  p_is_published boolean,
  p_expected_updated_at timestamptz DEFAULT NULL
) RETURNS json
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_temp', 'pg_catalog'
AS $$
DECLARE
  v_uid           uuid;
  v_app_role      text;
  v_result        json;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  SELECT app_role INTO v_app_role
    FROM public.profiles
   WHERE id = v_uid AND deleted_at IS NULL AND is_active = true;

  IF v_app_role IS NULL THEN
    RAISE EXCEPTION 'Account not found or deactivated' USING ERRCODE = '28000';
  END IF;

  IF v_app_role <> 'admin' THEN
    RAISE EXCEPTION 'Only admins can manage legal pages' USING ERRCODE = '42501';
  END IF;

  -- Optimistic concurrency: if caller provided expected timestamp,
  -- compare with current row to detect concurrent edits by another admin.
  -- legal_pages.slug has a UNIQUE constraint, so the SELECT returns at most
  -- one row. If no row exists yet (first save for this slug), v_current is
  -- NULL and we skip the conflict check; the INSERT branch of the upsert
  -- runs normally.
  --
  -- FOR UPDATE locks the row for the duration of this transaction so two
  -- concurrent invocations cannot both pass the equality check (without the
  -- lock, both could read the same updated_at, both pass, and the second
  -- UPDATE would silently overwrite the first). On the new-row path the
  -- SELECT returns no rows so FOR UPDATE has no effect; the unique slug
  -- constraint serializes the subsequent INSERT.
  --
  -- On conflict, the RAISE includes the current updated_at as DETAIL so the
  -- client can adopt the live baseline directly (no extra refetch needed).
  -- NOTE: DETAIL is surfaced to clients via PostgREST. Only include
  -- non-sensitive fields here; do not paste this pattern verbatim onto
  -- tables where the timestamp/values would leak across tenants.
  IF p_expected_updated_at IS NOT NULL THEN
    DECLARE
      v_current_updated_at timestamptz;
    BEGIN
      SELECT updated_at INTO v_current_updated_at
        FROM public.legal_pages
       WHERE slug = p_slug
       FOR UPDATE;

      IF v_current_updated_at IS NOT NULL
         AND v_current_updated_at <> p_expected_updated_at THEN
        RAISE EXCEPTION 'concurrent_modification'
          USING ERRCODE = '40001',
                DETAIL = json_build_object(
                  'current_updated_at', v_current_updated_at
                )::text;
      END IF;
    END;
  END IF;

  INSERT INTO public.legal_pages (slug, title, content_html, is_published, published_at, created_by, updated_by)
  VALUES (p_slug, p_title, p_content_html, p_is_published,
          CASE WHEN p_is_published THEN now() ELSE NULL END, v_uid, v_uid)
  ON CONFLICT (slug) DO UPDATE SET
    title        = EXCLUDED.title,
    content_html = EXCLUDED.content_html,
    is_published = EXCLUDED.is_published,
    published_at = CASE
                     WHEN EXCLUDED.is_published AND NOT legal_pages.is_published THEN now()
                     WHEN NOT EXCLUDED.is_published THEN NULL
                     ELSE legal_pages.published_at
                   END,
    updated_by   = v_uid,
    deleted_at   = NULL,
    deleted_by   = NULL
  RETURNING json_build_object(
    'id', id, 'slug', slug, 'title', title, 'content_html', content_html,
    'is_published', is_published, 'published_at', published_at,
    'updated_at', updated_at, 'updated_by', updated_by,
    'updated_by_name', CASE
      WHEN updated_by IS NULL THEN NULL::text
      ELSE COALESCE(
        (SELECT COALESCE(NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.email)
         FROM public.profiles pr WHERE pr.id = updated_by AND pr.deleted_at IS NULL LIMIT 1),
        'Unknown user')
    END
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- Step 3: re-issue grants for the new signature (the DROP nuked the old grants).
-- Use GRANT EXECUTE (least privilege) instead of GRANT ALL.
REVOKE ALL ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz) FROM anon;
GRANT EXECUTE ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz) TO service_role;

-- Step 4: document the new parameter.
COMMENT ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz) IS
  'Create or update a legal page. Optional p_expected_updated_at enables optimistic concurrency: if provided and differs from the row''s current updated_at, RAISE 40001 (concurrent_modification). Response includes updated_by_name from profiles. Admin-only.';
