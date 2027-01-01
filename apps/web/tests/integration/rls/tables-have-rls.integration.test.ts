import { expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

it.skipIf(!RUN)("every table has row level security on (integration)", () => {
  const open = runSqlLocally(`
    select pg_class.oid::regclass from pg_class
    join pg_namespace on pg_namespace.oid = relnamespace
    where nspowner in ('postgres'::regrole, 'pg_database_owner'::regrole)
      and nspname not in ('extensions', '_realtime', 'supabase_migrations') and relkind in ('r', 'p') and not relrowsecurity
  `);
  expect(open).toBe("");
});
