-- Migration: switch get_legal_page from LANGUAGE plpgsql to LANGUAGE sql
--
-- Task B5 (pattern audit 2026-05-19): get_legal_page is declared as
-- LANGUAGE plpgsql but is a pure SELECT with no PL/pgSQL constructs
-- (no IF/LOOP/exception handling, no plpgsql-only features). A LANGUAGE sql
-- function is eligible for query planner inlining, which is meaningfully
-- cheaper for a single-row anonymous SELECT called on every public
-- /terms and /privacy hit.
--
-- Only the language is changing. Signature, return shape, search_path,
-- ownership, grants, and behavior remain identical.
--
-- Strategy: CREATE OR REPLACE FUNCTION. No downtime, no caller impact.

CREATE OR REPLACE FUNCTION "public"."get_legal_page"("p_slug" "text") RETURNS json
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
  SELECT json_build_object(
    'slug',         lp.slug,
    'title',        lp.title,
    'content_html', lp.content_html,
    'updated_at',   lp.updated_at
  )
  FROM public.legal_pages lp
  WHERE lp.slug = p_slug
    AND lp.is_published = true
    AND lp.deleted_at IS NULL;
$$;

-- ---------------------------------------------------------------------------
-- ROLLBACK (manual; not auto-run)
-- ---------------------------------------------------------------------------
-- ROLLBACK: restore the original plpgsql body:
--   CREATE OR REPLACE FUNCTION "public"."get_legal_page"("p_slug" "text") RETURNS json
--       LANGUAGE "plpgsql" STABLE
--       SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
--       AS $$
--   DECLARE
--     v_result json;
--   BEGIN
--     SELECT json_build_object(
--       'slug',         lp.slug,
--       'title',        lp.title,
--       'content_html', lp.content_html,
--       'updated_at',   lp.updated_at
--     ) INTO v_result
--     FROM public.legal_pages lp
--     WHERE lp.slug = p_slug
--       AND lp.is_published = true
--       AND lp.deleted_at IS NULL;
--
--     RETURN v_result;
--   END;
--   $$;
