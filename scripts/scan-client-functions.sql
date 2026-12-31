SET search_path = '';

WITH RECURSIVE
session_stop AS (
  SELECT 'identity_private.session_actor(boolean)'::regprocedure::oid AS function_oid
),
schema_names AS (
  SELECT string_agg(nspname, '|' ORDER BY length(nspname) DESC) AS alternatives
  FROM pg_catalog.pg_namespace
  WHERE nspname NOT LIKE 'pg\_%' AND nspname <> 'information_schema'
),
roots AS (
  SELECT p.oid, p.proname AS name
  FROM pg_catalog.pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace
    AND p.prokind = 'f'
    AND p.prorettype NOT IN ('trigger'::regtype, 'event_trigger'::regtype)
    AND (has_function_privilege('anon', p.oid, 'EXECUTE')
      OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
),
source AS MATERIALIZED (
  SELECT p.oid, l.lanname AS language, p.proconfig, code.body, code.without_literals
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_language l ON l.oid = p.prolang
  CROSS JOIN LATERAL (
    SELECT lower(replace(regexp_replace(
      coalesce(pg_get_function_sqlbody(p.oid), p.prosrc),
      $re$(\me'(?:[^'\\]|\\.|'')*'|'(?:[^']|'')*')|--[^\n]*|/\*(?:[^*]|\*+[^*/])*\*+/$re$, '\1 ', 'g'
    ), '"', '')) AS body
  ) uncommented
  CROSS JOIN LATERAL (
    SELECT uncommented.body, regexp_replace(uncommented.body, $re$\me'(?:[^'\\]|\\.|'')*'|'(?:[^']|'')*'$re$, ' ', 'g')
      AS without_literals
  ) code
  WHERE p.prokind = 'f'
    AND n.nspname <> 'information_schema' AND n.nspname NOT LIKE 'pg\_%'
),
named_objects AS MATERIALIZED (
  SELECT DISTINCT s.oid AS function_oid, n.oid AS schema_oid, found.parts[2] AS name
  FROM source s
  CROSS JOIN schema_names
  CROSS JOIN LATERAL regexp_matches(
    s.body, '\m(' || schema_names.alternatives || ')\s*\.\s*([a-z_][a-z0-9_$]*)', 'g'
  ) AS found(parts)
  JOIN pg_catalog.pg_namespace n ON n.nspname = found.parts[1]
  WHERE s.language IN ('sql', 'plpgsql')
),
uses AS MATERIALIZED (
  SELECT 'pg_proc'::regclass AS from_kind, o.function_oid AS from_oid, false AS only_with_policies,
         'pg_proc'::regclass AS to_kind, p.oid AS to_oid
  FROM named_objects o
  JOIN pg_catalog.pg_proc p ON p.pronamespace = o.schema_oid AND lower(p.proname) = o.name
  UNION ALL
  SELECT 'pg_proc'::regclass, o.function_oid, false, 'pg_class'::regclass, c.oid
  FROM named_objects o
  JOIN pg_catalog.pg_class c ON c.relnamespace = o.schema_oid AND lower(c.relname) = o.name
  WHERE c.relkind IN ('r', 'p', 'm', 'f', 'v')
  UNION ALL
  SELECT 'pg_class'::regclass, r.ev_class, false, d.refclassid, d.refobjid
  FROM pg_catalog.pg_rewrite r
  JOIN pg_catalog.pg_class v ON v.oid = r.ev_class AND v.relkind = 'v'
  JOIN pg_catalog.pg_depend d ON d.classid = 'pg_rewrite'::regclass AND d.objid = r.oid
  WHERE d.refobjid <> r.ev_class
  UNION ALL
  SELECT 'pg_class'::regclass, policy.polrelid, true, d.refclassid, d.refobjid
  FROM pg_catalog.pg_policy policy
  JOIN pg_catalog.pg_class c ON c.oid = policy.polrelid AND c.relrowsecurity
  JOIN pg_catalog.pg_depend d ON d.classid = 'pg_policy'::regclass AND d.objid = policy.oid
  WHERE policy.polcmd IN ('r', '*')
    AND policy.polroles && ARRAY[0::oid, 'anon'::regrole::oid, 'authenticated'::regrole::oid]
    AND d.refobjid <> policy.polrelid
),
reached AS (
  SELECT r.oid AS root, 'pg_proc'::regclass AS kind, r.oid, false AS behind_session,
         CASE WHEN p.prosecdef THEN NOT (o.rolsuper OR o.rolbypassrls) ELSE true END AS policies_apply
  FROM roots r
  JOIN pg_catalog.pg_proc p ON p.oid = r.oid
  JOIN pg_catalog.pg_roles o ON o.oid = p.proowner
  UNION
  SELECT r.root, u.to_kind, u.to_oid,
         r.behind_session OR (r.kind = 'pg_proc'::regclass AND r.oid = session_stop.function_oid),
         CASE
           WHEN u.to_kind = 'pg_proc'::regclass AND p.prosecdef THEN NOT (o.rolsuper OR o.rolbypassrls)
           WHEN u.to_kind = 'pg_class'::regclass AND from_view.relkind = 'v'
             AND NOT coalesce('security_invoker=true' = ANY (from_view.reloptions), false)
             THEN NOT (vo.rolsuper OR vo.rolbypassrls)
           ELSE r.policies_apply
         END
  FROM reached r
  CROSS JOIN session_stop
  JOIN uses u ON u.from_kind = r.kind AND u.from_oid = r.oid
  LEFT JOIN pg_catalog.pg_proc p ON u.to_kind = 'pg_proc'::regclass AND p.oid = u.to_oid
  LEFT JOIN pg_catalog.pg_roles o ON o.oid = p.proowner
  LEFT JOIN pg_catalog.pg_class from_view ON r.kind = 'pg_class'::regclass AND from_view.oid = r.oid
  LEFT JOIN pg_catalog.pg_roles vo ON vo.oid = from_view.relowner
  WHERE u.to_kind IN ('pg_proc'::regclass, 'pg_class'::regclass)
    AND (r.policies_apply OR NOT u.only_with_policies)
),
reached_tables AS (
  SELECT DISTINCT r.root, r.behind_session, format('%s.%s', n.nspname, c.relname) AS name
  FROM reached r
  JOIN pg_catalog.pg_class c ON r.kind = 'pg_class'::regclass AND c.oid = r.oid AND c.relkind <> 'v'
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname NOT LIKE 'pg\_%' AND n.nspname <> 'information_schema'
),
reached_functions AS (
  SELECT DISTINCT r.root, r.behind_session, s.oid,
         s.without_literals ~ ('\m(insert\s+into|merge\s+into|delete\s+from|update\s+(only\s+)?('
           || schema_names.alternatives || ')\s*\.)') AS writes,
         CASE
           WHEN s.language IN ('c', 'internal') THEN NULL
           WHEN s.language NOT IN ('sql', 'plpgsql') THEN 'is written in ' || s.language
           WHEN s.without_literals ~ '\m(execute|query_to_xml\w*|cursor_to_xml\w*|ts_stat|dblink\w*)\M' THEN 'has dynamic SQL'
           WHEN NOT coalesce('search_path=""' = ANY (s.proconfig), false) THEN 'has a search path that is not empty'
         END AS problem
  FROM reached r
  CROSS JOIN schema_names
  JOIN source s ON r.kind = 'pg_proc'::regclass AND s.oid = r.oid
)
SELECT json_build_object(
  'sessionTables', (SELECT json_agg(DISTINCT name ORDER BY name) FROM reached_tables WHERE behind_session),
  'functions', (
    SELECT json_agg(json_build_object(
      'name', r.name,
      'writes', (SELECT bool_or(f.writes) FROM reached_functions f WHERE f.root = r.oid),
      'isVolatile', p.provolatile = 'v',
      'readsTables', EXISTS (SELECT FROM reached_tables t WHERE t.root = r.oid),
      'tables', (
        SELECT coalesce(json_agg(t.name ORDER BY t.name), '[]'::json)
        FROM reached_tables t WHERE t.root = r.oid AND NOT t.behind_session
      ),
      'decidesAccess', p.prorettype IN ('boolean'::regtype, 'uuid'::regtype) OR EXISTS (
        SELECT FROM pg_catalog.pg_depend d
        WHERE d.classid = 'pg_policy'::regclass AND d.refclassid = 'pg_proc'::regclass AND d.refobjid = r.oid
      ),
      'problems', (
        SELECT coalesce(json_agg(f.oid::regprocedure || ' ' || f.problem ORDER BY f.oid::regprocedure::text), '[]'::json)
        FROM reached_functions f WHERE f.root = r.oid AND NOT f.behind_session AND f.problem IS NOT NULL
      )
    ) ORDER BY r.name)
    FROM roots r
    JOIN pg_catalog.pg_proc p ON p.oid = r.oid
  )
);
