-- ============================================================
-- Review Iteration 2 Fixes
-- Risk: SAFE (additive constraint only)
-- ============================================================

-- 3k: Cap document_version length to prevent abuse
ALTER TABLE public.user_consents
  ADD CONSTRAINT document_version_max_length
  CHECK (length(document_version) <= 50);
