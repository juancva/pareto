// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues, deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Ab12345678.";
const DENIED = "42501";
const NEEDS_OWNER = "ORG01";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

interface TestUser {
  id: string;
  email: string;
  client: SupabaseClient;
}

describe.skipIf(!RUN)("user lifecycle rules enforced by the database (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY || "unset");
  const users: TestUser[] = [];
  let first: TestUser;
  let second: TestUser;
  let orgId: string;

  async function createUser(label: string): Promise<TestUser> {
    const email = `lifecycle-${label}-${randomUUID()}@example.com`;
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { data, error } = await client.auth.signUp({ email, password: PASSWORD });
    if (error || !data.user) throw new Error(`signUp failed: ${error?.message}`);
    const user = { id: data.user.id, email, client };
    users.push(user);
    return user;
  }

  async function setProfile(user: TestUser, values: Record<string, unknown>) {
    const { error } = await service.from("profiles").update(values).eq("id", user.id);
    if (error) throw new Error(`profile fixture failed: ${error.message}`);
  }

  beforeAll(async () => {
    first = await createUser("first");
    second = await createUser("second");
    const { data, error } = await service
      .from("profiles")
      .select("organization_id")
      .eq("id", first.id)
      .single();
    if (error) throw new Error(`organization lookup failed: ${error.message}`);
    orgId = data.organization_id;
    await setProfile(second, { organization_id: orgId, org_role: "owner" });
  });

  afterAll(() =>
    deleteTestColleagues(
      service,
      users.map(({ id }) => id),
    ),
  );

  it("deleting a user keeps who acted in the audit log and clears only the reference in their consents", async () => {
    const leaving = await createUser("leaving");
    const page = await service.from("legal_pages").select("version").eq("slug", "privacy").single();
    const { error: consentError } = await service.rpc("record_consent", {
      p_user_id: leaving.id,
      p_document_type: "privacy_policy",
      p_document_version: String(page.data?.version),
    });
    expect(consentError).toBeNull();
    const audit = await service
      .from("audit_logs")
      .insert({ user_id: leaving.id, action: "lifecycle.test", entity_type: "user" })
      .select()
      .single();
    expect(audit.error).toBeNull();
    const consent = await service.from("user_consents").select().eq("user_id", leaving.id).single();

    const whileUserExists = await service
      .from("audit_logs")
      .update({ user_id: null })
      .eq("id", audit.data.id);
    expect(whileUserExists.error?.code).toBe(DENIED);

    await deleteTestUser(service, leaving.id);
    users.splice(users.indexOf(leaving), 1);

    const auditAfter = await service.from("audit_logs").select().eq("id", audit.data.id).single();
    expect(auditAfter.data).toEqual(audit.data);
    const consentAfter = await service
      .from("user_consents")
      .select()
      .eq("id", consent.data.id)
      .single();
    expect(consentAfter.data).toEqual({ ...consent.data, user_id: null, created_by: null });

    for (const change of [{ action: "tampered" }, { user_id: null }]) {
      const editAfter = await service.from("audit_logs").update(change).eq("id", audit.data.id);
      expect(editAfter.error?.code).toBe(DENIED);
    }
  });

  it.each([
    ["analytics_events", { event_name: "lifecycle.test" }],
    ["email_logs", { to_email: "leaving@example.com", subject: "Hi", template: "lifecycle" }],
  ])("deleting a user keeps their %s row without their id", async (table, values) => {
    const leaving = await createUser(`with-${table.replace("_", "-")}`);
    const row = await service
      .from(table)
      .insert({ user_id: leaving.id, ...values })
      .select()
      .single();
    expect(row.error).toBeNull();

    expect((await service.auth.admin.deleteUser(leaving.id)).error).toBeNull();
    users.splice(users.indexOf(leaving), 1);

    const after = await service.from(table).select().eq("id", row.data.id).single();
    expect(after.data).toEqual({ ...row.data, user_id: null });
  });

  it("lets only the trusted server record a consent", async () => {
    const forged = await first.client.rpc("record_consent", {
      p_user_id: first.id,
      p_document_type: "terms_of_service",
      p_document_version: "forged",
      p_ip_address: "203.0.113.1",
    });
    expect(forged.error?.code).toBe(DENIED);

    const inserted = await first.client
      .from("user_consents")
      .insert({ user_id: first.id, document_type: "terms_of_service", document_version: "forged" });
    expect(inserted.error?.code).toBe(DENIED);

    const stored = await service.from("user_consents").select("id").eq("user_id", first.id);
    expect(stored.data).toEqual([]);
  });

  it("deletes a user who uploaded an avatar", async () => {
    const leaving = await createUser("with-avatar");
    const path = `${leaving.id}/${randomUUID()}.webp`;
    const { error: uploadError } = await leaving.client.storage
      .from("avatars")
      .upload(path, new Blob(["x"], { type: "image/webp" }));
    expect(uploadError).toBeNull();

    try {
      expect((await service.auth.admin.deleteUser(leaving.id)).error).toBeNull();
      users.splice(users.indexOf(leaving), 1);
      const profile = await service.from("profiles").select("id").eq("id", leaving.id);
      expect(profile.data).toEqual([]);
    } finally {
      await service.storage.from("avatars").remove([path]);
    }
  });

  it("refuses storage writes and activity from a deactivated user", async () => {
    const paused = await createUser("paused");
    const upload = () =>
      paused.client.storage
        .from("avatars")
        .upload(`${paused.id}/avatar.webp`, new Blob(["x"], { type: "image/webp" }), {
          upsert: true,
        });
    expect((await upload()).error).toBeNull();

    await setProfile(paused, { is_active: false, deactivated_at: new Date().toISOString() });

    expect((await upload()).error).not.toBeNull();
    await paused.client.storage.from("avatars").remove([`${paused.id}/avatar.webp`]);
    const kept = await service.storage.from("avatars").list(paused.id);
    expect(kept.data?.map((file) => file.name)).toEqual(["avatar.webp"]);

    expect((await paused.client.rpc("touch_user_activity")).error).toBeNull();
    const activity = await service.from("user_activity").select().eq("user_id", paused.id);
    expect(activity.data).toEqual([]);
    await service.storage.from("avatars").remove([`${paused.id}/avatar.webp`]);
  });

  it("refuses every app asset write from a deactivated admin", async () => {
    const admin = await createUser("paused-admin");
    await setProfile(admin, { app_role: "admin" });
    const assets = admin.client.storage.from("app-assets");
    const image = (content: string) => new Blob([content], { type: "image/png" });
    const existing = `lifecycle-${randomUUID()}.png`;
    const added = `lifecycle-${randomUUID()}.png`;
    expect((await assets.upload(existing, image("original"))).error).toBeNull();

    try {
      await setProfile(admin, { is_active: false, deactivated_at: new Date().toISOString() });

      const answers = {
        insert: (await assets.upload(added, image("added"))).error?.message ?? "allowed",
        update: (await assets.update(existing, image("changed"))).error?.message ?? "allowed",
        removed: (await assets.remove([existing])).data?.map(({ name }) => name),
      };
      expect(answers).toEqual({
        insert: expect.stringMatching(/row-level security/),
        update: expect.stringMatching(/row-level security/),
        removed: [],
      });
      const kept = await service.storage.from("app-assets").download(existing);
      expect(await kept.data?.text()).toBe("original");
    } finally {
      await service.storage.from("app-assets").remove([existing, added]);
    }
  });

  it.each(["files", "temp"])("refuses an unsigned upload to the %s bucket", async (bucket) => {
    const { error } = await first.client.storage
      .from(bucket)
      .upload(`${first.id}/${randomUUID()}.pdf`, new Blob(["x"], { type: "application/pdf" }));
    expect(error?.message).toMatch(/row-level security/);
  });

  it("never stores a user as half deactivated", async () => {
    const { error } = await service
      .from("profiles")
      .update({ is_active: false, deactivated_at: null })
      .eq("id", second.id);
    expect(error?.message).toMatch(/profiles_active_state_agrees/);
  });

  it("hides a colleague's profile row but keeps your own", async () => {
    const { data, error } = await first.client.from("profiles").select("id");
    expect(error).toBeNull();
    expect(data).toEqual([{ id: first.id }]);
  });

  it("keeps an owner when two owners demote each other at the same time", async () => {
    const demote = (caller: TestUser, target: TestUser) =>
      caller.client.rpc("update_member_role", {
        p_user_id: target.id,
        p_new_role: "member",
        p_org_id: orgId,
      });

    for (let round = 0; round < 15; round += 1) {
      await setProfile(first, { org_role: "owner" });
      await setProfile(second, { org_role: "owner" });
      const results = await Promise.all([demote(first, second), demote(second, first)]);
      expect(results.filter(({ error }) => !error)).toHaveLength(1);
    }
  });

  describe("an organization with members keeps an owner", () => {
    const refusal = { code: NEEDS_OWNER };
    let owner: TestUser;
    let member: TestUser;
    let admin: TestUser;

    const deactivate = (user: TestUser) =>
      service
        .from("profiles")
        .update({ is_active: false, deactivated_at: new Date().toISOString() })
        .eq("id", user.id);

    async function isActive(user: TestUser) {
      const { data } = await service.from("profiles").select("is_active").eq("id", user.id);
      return data?.[0]?.is_active;
    }

    beforeAll(async () => {
      owner = await createUser("owner");
      member = await createUser("member");
      admin = await createUser("admin");
      await setProfile(admin, { app_role: "admin" });
      const { data } = await service
        .from("profiles")
        .select("organization_id")
        .eq("id", owner.id)
        .single();
      await setProfile(member, { organization_id: data?.organization_id, org_role: "member" });
    });

    it("refuses to deactivate its only owner", async () => {
      const byAdmin = await admin.client.rpc("deactivate_user", { p_user_id: owner.id });
      expect(byAdmin.error).toMatchObject(refusal);
      expect((await deactivate(owner)).error).toMatchObject(refusal);
      expect(await isActive(owner)).toBe(true);
    });

    it("refuses to delete its only owner", async () => {
      expect((await service.auth.admin.deleteUser(owner.id)).error).not.toBeNull();
      expect(await isActive(owner)).toBe(true);
    });

    it("refuses to delete its only owner while a deactivated member could come back", async () => {
      expect((await deactivate(member)).error).toBeNull();
      expect((await service.auth.admin.deleteUser(owner.id)).error).not.toBeNull();
      expect((await deactivate(owner)).error).toBeNull();
      expect((await service.auth.admin.deleteUser(owner.id)).error).not.toBeNull();
      await setProfile(owner, { is_active: true, deactivated_at: null });
      await setProfile(member, { is_active: true, deactivated_at: null });
    });

    it("demotes and deactivates the same owner at once without a deadlock", async () => {
      const colleague = await createUser("colleague");
      const { data } = await service
        .from("profiles")
        .select("organization_id")
        .eq("id", owner.id)
        .single();
      const organizationId = data?.organization_id;
      for (let round = 0; round < 15; round += 1) {
        await setProfile(colleague, {
          organization_id: organizationId,
          org_role: "owner",
          is_active: true,
          deactivated_at: null,
        });
        const [demotion, deactivation] = await Promise.all([
          owner.client.rpc("update_member_role", {
            p_user_id: colleague.id,
            p_new_role: "member",
            p_org_id: organizationId,
          }),
          admin.client.rpc("deactivate_user", { p_user_id: colleague.id }),
        ]);
        expect(deactivation.error).toBeNull();
        expect(demotion.error?.code).not.toBe("40P01");
      }
    });

    it("lets only one of two owners leave at the same time", async () => {
      const third = await createUser("third");
      const { data } = await service
        .from("profiles")
        .select("organization_id")
        .eq("id", owner.id)
        .single();
      await setProfile(third, { organization_id: data?.organization_id, org_role: "owner" });

      for (let round = 0; round < 10; round += 1) {
        const back = { is_active: true, deactivated_at: null };
        await setProfile(owner, back);
        await setProfile(third, back);
        const results = await Promise.all([deactivate(owner), deactivate(third)]);
        expect(results.map(({ error }) => error?.code ?? "left").sort()).toEqual([
          NEEDS_OWNER,
          "left",
        ]);
      }
    });
  });
});
