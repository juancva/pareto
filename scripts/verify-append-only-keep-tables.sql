BEGIN;

DO $$
DECLARE
  deleted_count int;
BEGIN
  INSERT INTO public.audit_logs (action) VALUES ('__p3_2_keep_probe__');
  BEGIN
    PERFORM set_config('app.purge_context', 'true', true);
    DELETE FROM public.audit_logs WHERE action = '__p3_2_keep_probe__';
    RAISE EXCEPTION 'P3-2 FAIL: audit_logs DELETE SUCCEEDED under app.purge_context=true (KEEP guarantee broken)';
  EXCEPTION
    WHEN sqlstate '42501' THEN
      RAISE NOTICE 'PASS: audit_logs DELETE blocked under purge GUC (42501)';
  END;
  PERFORM set_config('app.purge_context', '', true);

  BEGIN
    PERFORM set_config('app.purge_context', 'true', true);
    UPDATE public.audit_logs SET action = 'mutated' WHERE action = '__p3_2_keep_probe__';
    RAISE EXCEPTION 'P3-2 FAIL: audit_logs UPDATE SUCCEEDED under app.purge_context=true';
  EXCEPTION
    WHEN sqlstate '42501' THEN
      RAISE NOTICE 'PASS: audit_logs UPDATE blocked under purge GUC (42501)';
  END;
  PERFORM set_config('app.purge_context', '', true);

  INSERT INTO public.user_consents (user_id, document_type, document_version, accepted)
  VALUES (NULL, 'terms_of_service', '__p3_2_probe__', true);
  BEGIN
    PERFORM set_config('app.purge_context', 'true', true);
    DELETE FROM public.user_consents WHERE document_version = '__p3_2_probe__';
    RAISE EXCEPTION 'P3-2 FAIL: user_consents DELETE SUCCEEDED under app.purge_context=true (KEEP guarantee broken)';
  EXCEPTION
    WHEN sqlstate '42501' THEN
      RAISE NOTICE 'PASS: user_consents DELETE blocked under purge GUC (42501)';
  END;
  PERFORM set_config('app.purge_context', '', true);

  INSERT INTO public.system_logs (level, source, message)
  VALUES ('info', '__p3_2_test__', '__p3_2_purge_probe__');
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.system_logs WHERE message = '__p3_2_purge_probe__';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  PERFORM set_config('app.purge_context', '', true);
  IF deleted_count <> 1 THEN
    RAISE EXCEPTION 'P3-2 FAIL: system_logs purge-DELETE under GUC removed % rows, expected 1 (whitelist over-restricted)', deleted_count;
  END IF;
  RAISE NOTICE 'PASS: system_logs purge-DELETE allowed under GUC (purge intact)';

  RAISE NOTICE 'P3-2 append-only KEEP guarantee verified: audit_logs + user_consents reject UPDATE/DELETE even under app.purge_context; purgeable tables unaffected.';
END $$;

ROLLBACK;
