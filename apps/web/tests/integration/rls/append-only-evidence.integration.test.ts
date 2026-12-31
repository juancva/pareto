import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "../../utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

interface Evidence {
  table: string;
  row: Record<string, unknown>;
  change: Record<string, string | boolean>;
}

const EXPIRED = "2000-01-01T00:00:00Z";

describe.skipIf(!RUN)("evidence cannot be rewritten, even by service_role (integration)", () => {
  const service = serviceClient();

  it.each<Evidence>([
    {
      table: "audit_logs",
      row: { action: `append-only.${randomUUID()}` },
      change: { action: "tampered" },
    },
    {
      table: "user_consents",
      row: { slug: "terms", version: 1 },
      change: { user_agent: "tampered" },
    },
  ])("$table refuses UPDATE and DELETE", async ({ table, row, change }) => {
    const refused = { code: "42501", message: `permission denied for table ${table}` };
    const stored = await service.from(table).insert(row).select().single();
    expect(stored.error).toBeNull();
    const { id } = stored.data;

    const update = await service.from(table).update(change).eq("id", id);
    expect(update.error).toMatchObject(refused);
    const removal = await service.from(table).delete().eq("id", id);
    expect(removal.error).toMatchObject(refused);

    const after = await service.from(table).select().eq("id", id).single();
    expect(after.data).toEqual(stored.data);
  });

  it("no append-only table lets a role change, delete or empty its rows", () => {
    const tables = runSqlLocally(`
      select distinct tgrelid::regclass from pg_trigger
      where tgfoid = 'public.enforce_append_only()'::regprocedure order by 1
    `).split("\n");
    expect(tables).toEqual(expect.arrayContaining(["audit_logs", "user_consents", "email_events"]));

    const grants = runSqlLocally(`
      select relname, grantee::regrole, privilege_type from pg_class, aclexplode(relacl)
      where oid in (select tgrelid from pg_trigger
          where tgfoid = 'public.enforce_append_only()'::regprocedure)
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

  it("an email event that the provider sends twice is stored once", async () => {
    const id = `append-only.${randomUUID()}`;
    const event = {
      p_svix_id: id,
      p_email_id: id,
      p_event_type: "clicked",
      p_occurred_at: EXPIRED,
    };
    const record = async () => (await service.rpc("record_email_event", event)).data;
    expect([await record(), await record()]).toEqual([true, false]);
  });

  it.each([
    [
      "system_logs",
      "purge_system_logs",
      `(level, source, message, created_at) values
        ('info', 'test', 'expired', '${EXPIRED}'), ('info', 'test', 'recent', now())`,
      "message",
    ],
    [
      "email_logs",
      "purge_email_logs",
      `(to_email, subject, template, created_at) values
        ('a@example.test', 'expired', 'test', '${EXPIRED}'), ('a@example.test', 'recent', 'test', now())`,
      "subject",
    ],
    [
      "email_events",
      "purge_email_events",
      `(svix_id, email_id, event_type, occurred_at, created_at) values
        ('expired', 'purge-test', 'sent', now(), '${EXPIRED}'), ('recent', 'purge-test', 'sent', now(), now())`,
      "svix_id",
    ],
  ])("the retention purge of %s deletes only what expired", (table, purge, rows, label) => {
    const left = runSqlLocally(`
      \\set QUIET on
      begin;
      insert into public.${table} ${rows};
      do $$ begin perform public.${purge}(); end $$;
      select ${label} from public.${table} where ${label} in ('expired', 'recent');
      rollback;
    `);
    expect(left).toBe("recent");
  });
});
