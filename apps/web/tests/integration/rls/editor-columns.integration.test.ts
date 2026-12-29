import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const DENIED = "42501";
const EDITOR_COLUMNS = ["created_by", "updated_by", "deleted_by"];

describe.skipIf(!RUN)("who edited the settings and legal pages (integration)", () => {
  const service = serviceClient();
  const visitor = visitorClient();
  const userIds: string[] = [];
  let standard: SupabaseClient;
  let admin: SupabaseClient;

  async function newPerson() {
    const person = await createSignedInPerson(service, "editor-columns");
    userIds.push(person.id);
    return person;
  }

  beforeAll(async () => {
    standard = (await newPerson()).client;
    const promoted = await newPerson();
    admin = promoted.client;
    const { error } = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", promoted.id);
    if (error) throw new Error(`admin fixture failed: ${error.message}`);
  });

  afterAll(async () => {
    for (const id of userIds) await deleteTestUser(service, id);
  });

  it.each(["app_settings", "legal_pages"])(
    "refuses the editor columns of %s to a visitor and a standard user",
    async (table) => {
      for (const client of [visitor, standard]) {
        for (const column of [...EDITOR_COLUMNS, "*"]) {
          expect((await client.from(table).select(column)).error?.code, column).toBe(DENIED);
        }
        expect(
          (await client.from(table).select("id").eq("updated_by", userIds[0])).error?.code,
        ).toBe(DENIED);
        expect((await client.from(table).select("id, updated_at")).error).toBeNull();
      }
    },
  );

  it("keeps the public settings and legal pages readable", async () => {
    for (const client of [visitor, standard, admin]) {
      const settings = await client.rpc("get_public_app_settings");
      expect(settings.error).toBeNull();
      expect(settings.data.map(({ key }: { key: string }) => key)).toContain("app_name");
      const terms = await client.rpc("get_legal_page", { p_slug: "terms" });
      expect(terms.error).toBeNull();
      expect(terms.data).toMatchObject({ slug: "terms", version: expect.any(Number) });
    }
  });

  it("gives a private setting only to an admin, and a deleted one to nobody", async () => {
    const setting = (name: string, changes: object) => ({
      key: `${name}_${randomUUID().replaceAll("-", "_")}`,
      value: "secret",
      value_type: "string",
      ...changes,
    });
    const hidden = setting("private", { is_public: false });
    const deleted = setting("deleted", { is_public: true, deleted_at: new Date().toISOString() });
    const shown = setting("public", { is_public: true });
    const keys = [hidden, deleted, shown].map(({ key }) => key);
    const keysFrom = async (client: SupabaseClient, read: string) => {
      const { data, error } = await client.rpc(read);
      expect(error).toBeNull();
      return data
        .map(({ key }: { key: string }) => key)
        .filter((key: string) => keys.includes(key));
    };
    for (const row of [hidden, deleted, shown]) {
      expect((await service.from("app_settings").insert(row)).error).toBeNull();
    }
    try {
      for (const client of [visitor, standard, admin]) {
        expect(await keysFrom(client, "get_public_app_settings")).toEqual([shown.key]);
      }
      expect(await keysFrom(standard, "get_app_settings")).toEqual([shown.key]);
      expect(await keysFrom(admin, "get_app_settings")).toEqual([hidden.key, shown.key]);
    } finally {
      expect((await service.from("app_settings").delete().in("key", keys)).error).toBeNull();
    }
  });
});
