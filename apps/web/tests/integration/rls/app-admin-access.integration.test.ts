// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const REFUSALS = ["42501", "28000"];

describe.skipIf(!RUN)("who is an App Admin and who is active (integration)", () => {
  const service = createClient(
    suiteAddress("SUPABASE_URL"),
    process.env.SUPABASE_SERVICE_ROLE_KEY || "unset",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  let admin: TestPerson;
  let standard: TestPerson;
  let deactivatedAdmin: TestPerson;
  let closedAdmin: TestPerson;

  async function setProfile({ id }: TestPerson, values: Record<string, unknown>) {
    const { error } = await service.from("profiles").update(values).eq("id", id);
    if (error) throw new Error(`profile fixture failed: ${error.message}`);
  }

  const staleLegalPage = (actorId: string | null) => ({
    p_slug: "terms",
    p_title: "Terms",
    p_content_html: "<p>Terms</p>",
    p_is_published: false,
    p_expected_updated_at: "2001-01-01T00:00:00Z",
    p_actor_id: actorId,
  });

  beforeAll(async () => {
    [admin, standard, deactivatedAdmin, closedAdmin] = await Promise.all([
      createSignedInPerson(service, "access-admin"),
      createSignedInPerson(service, "access-standard"),
      createSignedInPerson(service, "access-deactivated"),
      createSignedInPerson(service, "access-closed"),
    ]);
    const now = new Date().toISOString();
    await setProfile(admin, { app_role: "admin" });
    await setProfile(deactivatedAdmin, {
      app_role: "admin",
      is_active: false,
      deactivated_at: now,
    });
    await setProfile(closedAdmin, { app_role: "admin", deleted_at: now });
  });

  afterAll(async () => {
    for (const { id } of [admin, standard, deactivatedAdmin, closedAdmin]) {
      await deleteTestUser(service, id);
    }
  });

  it("answers with the state of the Profile, not only its role", async () => {
    const answers = async ({ client }: TestPerson) => [
      (await client.rpc("get_my_actor_id")).data !== null,
      (await client.rpc("is_admin")).data,
    ];
    expect(await answers(admin)).toEqual([true, true]);
    expect(await answers(standard)).toEqual([true, false]);
    expect(await answers(deactivatedAdmin)).toEqual([false, false]);
    expect(await answers(closedAdmin)).toEqual([false, false]);
  });

  it("saves a legal page only for an active App Admin that the server names", async () => {
    const saveAs = async (actorId: string | null) =>
      (await service.rpc("upsert_legal_page", staleLegalPage(actorId))).error?.code;
    expect(await saveAs(admin.id)).toBe("40001");
    const refused = [standard.id, deactivatedAdmin.id, closedAdmin.id, randomUUID(), null];
    for (const actorId of refused) expect(REFUSALS).toContain(await saveAs(actorId));

    const forged = await admin.client.rpc("upsert_legal_page", staleLegalPage(admin.id));
    expect(forged.error?.code).toBe("42501");
  });

  it("announces a file only for an active user", async () => {
    const announce = async ({ id }: TestPerson) =>
      (
        await service.rpc("create_user_file", {
          p_user_id: id,
          p_storage_path: `${id}/${randomUUID()}.pdf`,
          p_file_name: "file.pdf",
          p_file_size: 1,
          p_mime_type: "application/pdf",
        })
      ).error?.code;
    expect(await announce(standard)).toBeUndefined();
    expect(await announce(deactivatedAdmin)).toBe("28000");
    expect(await announce(closedAdmin)).toBe("28000");
  });

  it("writes the activity of a person at most once a minute", async () => {
    const lastActiveAt = async () => {
      const { data } = await service
        .from("user_activity")
        .select("last_active_at")
        .eq("user_id", standard.id)
        .maybeSingle();
      return data?.last_active_at ?? null;
    };
    const touchAfter = async (seconds: number) => {
      const stored = new Date(Date.now() - seconds * 1_000).toISOString();
      await service
        .from("user_activity")
        .update({ last_active_at: stored })
        .eq("user_id", standard.id);
      const before = await lastActiveAt();
      expect((await standard.client.rpc("touch_user_activity")).error).toBeNull();
      return (await lastActiveAt()) === before ? "kept" : "written";
    };

    expect(await lastActiveAt()).toBeNull();
    await standard.client.rpc("touch_user_activity");
    expect(await lastActiveAt()).not.toBeNull();
    expect(await touchAfter(30)).toBe("kept");
    expect(await touchAfter(90)).toBe("written");
  });
});
