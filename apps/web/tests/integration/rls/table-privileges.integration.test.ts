import { expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const READABLE_SIGNED_OUT = ["app_settings", "legal_pages"];
const READABLE_SIGNED_IN = [
  "app_settings",
  "audit_logs",
  "email_events",
  "email_logs",
  "legal_pages",
  "organization_members",
  "organizations",
  "profiles",
  "system_logs",
  "user_activity",
  "user_consents",
  "user_files",
];

const CLIENT_PRIVILEGES = `
  select distinct c.relname as table_name,
    case when acl.grantee = 0 then 'public' else acl.grantee::regrole::text end as grantee,
    acl.privilege_type as privilege
  from pg_class c
  cross join lateral (
    select * from aclexplode(c.relacl)
    union
    select column_acl.* from pg_attribute a cross join lateral aclexplode(a.attacl) column_acl
    where a.attrelid = c.oid and not a.attisdropped
  ) acl
  where c.relnamespace = 'public'::regnamespace
    and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
    and (acl.grantee = 0 or acl.grantee in ('anon'::regrole, 'authenticated'::regrole))
`;

const privilegesAfter = (
  change: string,
): Record<"table_name" | "grantee" | "privilege", string>[] =>
  JSON.parse(
    runSqlLocally(`
      \\set QUIET on
      begin;
      ${change}
      select coalesce(json_agg(p), '[]') from (${CLIENT_PRIVILEGES}) p;
      rollback;
    `),
  );

it.skipIf(!RUN)("browser roles only read tables; functions do the writing (integration)", () => {
  const rows = privilegesAfter("");

  expect(rows.filter(({ privilege }) => privilege !== "SELECT")).toEqual([]);
  const signedOut = rows.filter(({ grantee }) => grantee !== "authenticated");
  expect(signedOut.map(({ table_name }) => table_name).sort()).toEqual(READABLE_SIGNED_OUT);
  const signedIn = rows.filter(({ grantee }) => grantee === "authenticated");
  expect(signedIn.map(({ table_name }) => table_name).sort()).toEqual(READABLE_SIGNED_IN);
});

it.skipIf(!RUN)("a table created later gives browser roles nothing (integration)", () => {
  const rows = privilegesAfter("create table public.created_later (id uuid);");
  expect(rows.filter(({ table_name }) => table_name === "created_later")).toEqual([]);
});
