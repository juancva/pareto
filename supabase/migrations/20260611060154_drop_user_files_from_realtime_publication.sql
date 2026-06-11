-- Remove user_files from the supabase_realtime publication: no consumer exists
-- (postgres_changes is only used by notifications; the file-management UI reads
-- user_files via RPCs with no live subscription). Dead config reads as "a live
-- files feature exists" when it does not (realtime-rsc-boundary census, ADR-0132,
-- decided with the user 2026-06-11). Re-adding when a real consumer lands is one
-- line: ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.user_files;
--
-- Guarded: idempotent on databases where the table is already out of the
-- publication (e.g. a fork that squashed after this migration).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_files'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE ONLY public.user_files;
  END IF;
END;
$$;
