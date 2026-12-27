import { expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const READABLE_SIGNED_OUT = ["app_settings", "legal_pages"];
const READABLE_SIGNED_IN = [
  "analytics_events",
  "app_settings",
  "audit_logs",
  "email_events",
  "email_logs",
  "integration_logs",
  "legal_pages",
  "organization_members",
  "organizations",
  "profiles",
  "system_logs",
  "user_activity",
  "user_consents",
  "user_files",
];

it.skipIf(!RUN)(
  "browser roles only read tables; functions do the writing (integration)",
  async () => {
    const service = createClient(
      suiteAddress("SUPABASE_URL"),
      process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await service.rpc("get_client_table_privileges");
    expect(error).toBeNull();
    const rows = data as { table_name: string; grantee: string; privilege: string }[];

    expect(rows.filter(({ privilege }) => privilege !== "SELECT")).toEqual([]);
    const signedOut = rows.filter(({ grantee }) => grantee !== "authenticated");
    expect(signedOut.map(({ table_name }) => table_name).sort()).toEqual(READABLE_SIGNED_OUT);
    const signedIn = rows.filter(({ grantee }) => grantee === "authenticated");
    expect(signedIn.map(({ table_name }) => table_name).sort()).toEqual(READABLE_SIGNED_IN);
  },
);

it.skipIf(!RUN)("a table created later gives browser roles nothing (integration)", () => {
  const privileges = runSqlLocally(`
    \\set QUIET on
    begin;
    create table public.created_later (id uuid);
    select coalesce(json_agg(p), '[]') from public.get_client_table_privileges() p
    where p.table_name = 'created_later';
    rollback;
  `);
  expect(JSON.parse(privileges)).toEqual([]);
});
