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
    and (
      not (c.relrowsecurity and c.relforcerowsecurity)
      or exists (
        select 1
        from pg_policy p
        where p.polrelid = c.oid
          and p.polpermissive
          and (
            select bool_or(rule !~ 'my_memberships\\(\\)' or rule ~ ' OR ')
            from unnest(array[pg_get_expr(p.polqual, p.polrelid), pg_get_expr(p.polwithcheck, p.polrelid)]) rule
          )
      )
    )
  order by c.relname
`;

describe.skipIf(!RUN)("tables that belong to an organization (integration)", () => {
  it("force RLS, and each policy asks for a membership with no other way in", () => {
    expect(runSqlLocally(OPEN_WITHOUT_A_MEMBERSHIP)).toBe("");
  });

  it("are reported when one is open without a membership, and accepted otherwise", () => {
    const member = "organization_id in (select organization_id from public.my_memberships())";
    const enable = (table: string) =>
      `alter table public.${table} enable row level security, force row level security`;
    const policyUsing = (rule: string) => (table: string) =>
      `${enable(table)}; create policy p on public.${table} for select using (${rule})`;
    const tables = {
      accepted_for_members: policyUsing(member),
      accepted_without_policy: enable,
      open_to_any_session: policyUsing("auth.uid() is not null"),
      open_to_members_and_app_admins: policyUsing(`public.is_admin() or ${member}`),
      open_to_app_admins: policyUsing("public.is_admin()"),
      open_without_row_level_security: () => "",
    };
    const reported = runSqlLocally(`
      \\set QUIET on
      begin;
      ${Object.entries(tables)
        .map(
          ([name, secure]) =>
            `create table public.${name} (organization_id uuid); ${secure(name)};`,
        )
        .join("\n")}
      create policy p on public.organizations for select using (auth.uid() is not null);
      ${OPEN_WITHOUT_A_MEMBERSHIP};
      rollback;
    `).split("\n");
    expect(new Set(reported)).toEqual(
      new Set(["organizations", ...Object.keys(tables).filter((name) => name.startsWith("open"))]),
    );
  });
});
