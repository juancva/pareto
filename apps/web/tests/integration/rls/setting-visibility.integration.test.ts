import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("who sees a setting (integration)", () => {
  const service = serviceClient();
  const visitor = visitorClient();
  const userIds: string[] = [];
  let standard: SupabaseClient;
  let admin: SupabaseClient;

  async function newPerson() {
    const person = await createSignedInPerson(service, "settings");
    userIds.push(person.id);
    return person;
  }

  beforeAll(async () => {
    standard = (await newPerson()).client;
    const promoted = await newPerson();
    admin = promoted.client;
    await setProfile(service, promoted.id, { app_role: "admin" });
  });

  afterAll(async () => {
    for (const id of userIds) await deleteTestUser(service, id);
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
      expect((await standard.rpc("get_app_settings")).error?.code).toBe("42501");
      expect(await keysFrom(admin, "get_app_settings")).toEqual([hidden.key, shown.key]);
    } finally {
      expect((await service.from("app_settings").delete().in("key", keys)).error).toBeNull();
    }
  });
});
