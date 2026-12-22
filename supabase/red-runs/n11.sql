DROP EXTENSION index_advisor;
DROP EXTENSION hypopg;
CREATE EXTENSION hypopg WITH SCHEMA public;
CREATE EXTENSION index_advisor WITH SCHEMA extensions;
DO $$
DECLARE
  v_function regprocedure;
BEGIN
  FOR v_function IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'hypopg%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', v_function);
  END LOOP;
END $$;
