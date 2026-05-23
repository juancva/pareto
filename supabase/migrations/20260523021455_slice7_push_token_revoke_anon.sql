-- ============================================================
-- Slice 7 — register_push_token: REVOKE EXECUTE from anon
-- ============================================================
-- S7-SEC01: register_push_token is auth-gated internally (auth.uid() IS NULL
-- check at function start) but the squashed baseline grants EXECUTE to anon.
-- Least privilege: tighten to authenticated only. Anon calls now fail at the
-- grant layer instead of at the function body, reducing the attack surface
-- (no opportunity to leak function-existence via timing).
--
-- service_role retains EXECUTE (admin tooling + tests).
-- ============================================================

REVOKE EXECUTE ON FUNCTION public.register_push_token(text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.register_push_token(text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text, text) TO service_role;
