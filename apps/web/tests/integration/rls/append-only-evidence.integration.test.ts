import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("evidence cannot be rewritten, even by service_role (integration)", () => {
  it("no append-only table lets a role change, delete or empty its rows", () => {
    const tables = runSqlLocally(`
      select distinct tgrelid::regclass from pg_trigger
      where tgfoid = 'private.enforce_append_only()'::regprocedure order by 1
    `).split("\n");
    expect(tables).toEqual(expect.arrayContaining(["audit_logs", "user_consents"]));

    const grants = runSqlLocally(`
      select relname, grantee::regrole, privilege_type from pg_class, aclexplode(relacl)
      where oid in (select tgrelid from pg_trigger
          where tgfoid = 'private.enforce_append_only()'::regprocedure)
        and grantee <> relowner and privilege_type not in ('SELECT', 'INSERT')
    `);
    expect(grants).toBe("");
  });

  it.each([
    ["audit_logs", "insert into public.audit_logs (action) values ('probe')"],
    ["user_consents", "insert into public.user_consents (slug, version) values ('terms', 1)"],
    [
      "legal_page_versions",
      `insert into public.legal_page_versions (slug, version, title, content_html)
        values ('terms', 2147483647, 'probe', 'probe')`,
    ],
    [
      "email_template_versions",
      `insert into public.email_template_versions (template_key, version, name)
        values ('probe', 1, 'probe')`,
    ],
  ])("a retention purge cannot delete from %s", (table, insert) => {
    const purge = `begin;
      set local app.purge_context = 'true';
      ${insert};
      delete from public.${table};
      rollback;`;
    expect(() => runSqlLocally(purge)).toThrow(`Table ${table} is append-only`);
  });

  it.each([
    {
      table: "system_logs",
      days: 90,
      label: "message",
      columns: "level, source",
      values: "'info', 'test'",
    },
  ])("the retention purge of $table deletes only what is older than $days days", (purge) => {
    const { table, days, label, columns, values } = purge;
    const left = runSqlLocally(`
      \\set QUIET on
      begin;
      insert into public.${table} (${label}, created_at, ${columns}) values
        ('expired', now() - interval '${days + 1} days', ${values}),
        ('recent', now() - interval '${days - 1} days', ${values});
      do $$ begin perform private.purge_expired_rows(); end $$;
      select ${label} from public.${table} where ${label} in ('expired', 'recent');
      rollback;
    `);
    expect(left).toBe("recent");
  });
});
