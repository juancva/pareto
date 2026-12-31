import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const REFUSALS = ["42501", "28000"];

describe.skipIf(!RUN)("who is an App Admin and who is active (integration)", () => {
  const service = serviceClient();
  let admin: TestPerson;
  let standard: TestPerson;
  let deactivatedAdmin: TestPerson;
  let closedAdmin: TestPerson;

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
    await setProfile(service, admin.id, { app_role: "admin" });
    await setProfile(service, deactivatedAdmin.id, {
      app_role: "admin",
      is_active: false,
      deactivated_at: now,
    });
    await setProfile(service, closedAdmin.id, { app_role: "admin", deleted_at: now });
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
    const touch = async () =>
      expect((await standard.client.rpc("touch_user_activity")).error).toBeNull();
    const setLastActive = async (secondsAgo: number) => {
      const last_active_at = new Date(Date.now() - secondsAgo * 1_000).toISOString();
      const mine = service.from("user_activity").update({ last_active_at });
      expect((await mine.eq("user_id", standard.id)).error).toBeNull();
    };
    const secondsSinceActive = async () => {
      const mine = service.from("user_activity").select("last_active_at");
      const { data } = await mine.eq("user_id", standard.id).single();
      return (Date.now() - Date.parse(data!.last_active_at)) / 1_000;
    };

    await touch();
    await setLastActive(30);
    await touch();
    expect(await secondsSinceActive()).toBeGreaterThan(20);
    await setLastActive(90);
    await touch();
    expect(await secondsSinceActive()).toBeLessThan(20);
  });
});
