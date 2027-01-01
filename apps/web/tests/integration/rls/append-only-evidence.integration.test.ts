import { randomUUID } from "node:crypto";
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
    expect(tables).toEqual(expect.arrayContaining(["audit_logs", "user_consents", "email_events"]));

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

  it("an email event is never rewritten, not even by a retention purge", () => {
    const id = `append-only.${randomUUID()}`;
    const rewrite = `begin;
      set local app.purge_context = 'true';
      insert into public.email_events (svix_id, email_id, event_type, occurred_at)
        values ('${id}', '${id}', 'clicked', now());
      update public.email_events set event_type = 'opened' where svix_id = '${id}';
      rollback;`;
    expect(() => runSqlLocally(rewrite)).toThrow("Table email_events is append-only");
  });

  it("an email event that the provider repeats is recorded once", () => {
    const record = "select public.record_email_event('repeated', 'repeated', 'delivered', now())";
    const answers = runSqlLocally(`
      \\set QUIET on
      begin;
      set local role service_role;
      ${record};
      ${record};
      select count(*) from public.email_events where svix_id = 'repeated';
      rollback;
    `);
    expect(answers).toBe("t\nf\n1");
  });

  it.each([
    {
      table: "system_logs",
      days: 90,
      label: "message",
      columns: "level, source",
      values: "'info', 'test'",
    },
    {
      table: "email_logs",
      days: 180,
      label: "subject",
      columns: "to_email, template",
      values: "'a@example.test', 'test'",
    },
    {
      table: "email_events",
      days: 180,
      label: "svix_id",
      columns: "email_id, event_type, occurred_at",
      values: "'purge-test', 'sent', now()",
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
