// @vitest-environment node

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

interface Evidence {
  table: string;
  row: Record<string, string>;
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

  it("an admin finds what a person did by the id that outlives the account", async () => {
    const deletedUserId = randomUUID();
    const action = `append-only.${randomUUID()}`;
    const stored = await service.from("audit_logs").insert({ user_id: deletedUserId, action });
    expect(stored.error).toBeNull();

    const admin = createClient(
      suiteAddress("SUPABASE_URL"),
      process.env.SUPABASE_PUBLISHABLE_KEY || "unset",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const signedIn = await admin.auth.signInWithPassword({
      email: "admin@example.test",
      password: "Password123!",
    });
    expect(signedIn.error).toBeNull();

    const found = await admin.rpc("get_admin_audit_logs", { p_search: ` ${deletedUserId} ` });
    expect(found.error).toBeNull();
    expect(found.data).toMatchObject({ data: [{ action }], total_count: 1 });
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
