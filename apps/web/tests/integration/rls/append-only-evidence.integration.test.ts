// @vitest-environment node

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

interface Evidence {
  table: string;
  row: Record<string, unknown>;
  change: Record<string, string | boolean>;
  refusal: string;
}

describe.skipIf(!RUN)("evidence cannot be rewritten, even by service_role (integration)", () => {
  const service = createClient(
    suiteAddress("SUPABASE_URL"),
    process.env.SUPABASE_SERVICE_ROLE_KEY || "unset",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  it.each<Evidence>([
    {
      table: "audit_logs",
      row: { action: `append-only.${randomUUID()}` },
      change: { action: "tampered" },
      refusal: "permission denied for table audit_logs",
    },
    {
      table: "user_consents",
      row: { document_type: "terms_of_service", document_version: randomUUID() },
      change: { accepted: false },
      refusal: "is append-only",
    },
  ])("$table refuses UPDATE and DELETE", async ({ table, row, change, refusal }) => {
    const refused = { code: "42501", message: expect.stringContaining(refusal) };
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

  it("audit_logs gives service_role nothing but reading and adding rows", () => {
    const privileges = runSqlLocally(`
      select privilege_type from pg_class, aclexplode(relacl)
      where oid = 'public.audit_logs'::regclass and grantee = 'service_role'::regrole
      order by 1
    `);
    expect(privileges.split("\n")).toEqual(["INSERT", "SELECT"]);
  });

  it.each([
    ["audit_logs", "insert into public.audit_logs (action) values ('probe')"],
    [
      "user_consents",
      `insert into public.user_consents (document_type, document_version)
        values ('terms_of_service', 'probe')`,
    ],
    [
      "legal_page_versions",
      `insert into public.legal_page_versions (slug, version, title, content_html)
        values ('terms', 2147483647, 'probe', 'probe')`,
    ],
  ])("a retention purge cannot delete from %s", (table, insert) => {
    const purge = `begin;
      set local app.purge_context = 'true';
      ${insert};
      delete from public.${table};
      rollback;`;
    expect(() => runSqlLocally(purge)).toThrow(`Table ${table} is append-only`);
  });

  it("an email event is never rewritten", () => {
    const id = `append-only.${randomUUID()}`;
    const rewrite = `begin;
      insert into public.email_events (svix_id, email_id, event_type, occurred_at, payload)
        values ('${id}', '${id}', 'clicked', now(), '{}');
      update public.email_events set event_type = 'opened' where svix_id = '${id}';
      rollback;`;
    expect(() => runSqlLocally(rewrite)).toThrow("Table email_events is append-only");
  });

  it("the retention purge still deletes expired system logs", async () => {
    const message = `append-only.${randomUUID()}`;
    const expired = await service
      .from("system_logs")
      .insert({ level: "info", source: "test", message, created_at: "2000-01-01T00:00:00Z" });
    expect(expired.error).toBeNull();

    expect((await service.rpc("purge_system_logs")).error).toBeNull();

    const after = await service.from("system_logs").select("id").eq("message", message);
    expect(after.data).toEqual([]);
  });
});
