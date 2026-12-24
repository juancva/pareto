// @vitest-environment node

import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const OPEN_WITHOUT_A_MEMBERSHIP = `
  select c.relname
  from pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind in ('r', 'p')
    and (
      c.relname = 'organizations'
      or exists (
        select 1
        from pg_attribute a
        where a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped
      )
    )
    and c.relname <> 'profiles'
    and (
      not (c.relrowsecurity and c.relforcerowsecurity)
      or exists (
        select 1
        from pg_policy p
        where p.polrelid = c.oid
          and p.polpermissive
          and (
            coalesce(pg_get_expr(p.polqual, p.polrelid), 'my_memberships()') !~ 'my_memberships\\(\\)'
            or coalesce(pg_get_expr(p.polwithcheck, p.polrelid), 'my_memberships()') !~ 'my_memberships\\(\\)'
          )
      )
    )
  order by c.relname
`;

const withTable = (policy: string) =>
  runSqlLocally(`
    begin;
    create table public.forgotten (organization_id uuid);
    ${policy}
    ${OPEN_WITHOUT_A_MEMBERSHIP};
    rollback;
  `);

const ENABLE = "alter table public.forgotten enable row level security, force row level security;";
const policyUsing = (rule: string) =>
  `${ENABLE} create policy p on public.forgotten for select using (${rule});`;

describe.skipIf(!RUN)("tables that belong to an organization (integration)", () => {
  it("are all closed to a person without a membership", () => {
    expect(runSqlLocally(OPEN_WITHOUT_A_MEMBERSHIP)).toBe("");
  });

  it.each([
    ["without row level security", ""],
    ["open to any session", policyUsing("auth.uid() is not null")],
    ["open to platform admins", policyUsing("public.is_admin()")],
  ])("would be reported when one is %s", (_mistake, policy) => {
    expect(withTable(policy)).toContain("forgotten");
  });

  it("include the organizations themselves", () => {
    const opened = runSqlLocally(`
      begin;
      create policy p on public.organizations for select using (auth.uid() is not null);
      ${OPEN_WITHOUT_A_MEMBERSHIP};
      rollback;
    `);
    expect(opened).toContain("organizations");
  });

  it("are accepted with no policy, or with one that asks for the memberships", () => {
    const member = "organization_id in (select organization_id from public.my_memberships())";
    expect(withTable(ENABLE)).not.toContain("forgotten");
    expect(withTable(policyUsing(member))).not.toContain("forgotten");
  });
});
