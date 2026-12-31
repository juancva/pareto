import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestColleagues, deleteTestUser } from "@/tests/utils/delete-test-user";
import { orgRoleOf, ownOrganizationId, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks } from "@/tests/utils/run-sql";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const DENIED = "42501";
const NEEDS_OWNER = "ORG01";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("user lifecycle rules enforced by the database (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY || "unset");
  const users: TestPerson[] = [];
  let first: TestPerson;
  let second: TestPerson;
  let orgId: string;

  async function createUser(label: string): Promise<TestPerson> {
    const user = await createSignedInPerson(service, `lifecycle-${label}`);
    users.push(user);
    return user;
  }

  beforeAll(async () => {
    first = await createUser("first");
    second = await createUser("second");
    orgId = await ownOrganizationId(first.client);
    await setMembership(service, orgId, second.id, "owner");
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
      p_slug: "privacy",
      p_version: page.data?.version,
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
    expect(consentAfter.data).toEqual({ ...consent.data, user_id: null });

    for (const change of [{ action: "tampered" }, { user_id: null }]) {
      const editAfter = await service.from("audit_logs").update(change).eq("id", audit.data.id);
      expect(editAfter.error?.code).toBe(DENIED);
    }
  });

  it("deleting a user keeps their email log without their id", async () => {
    const leaving = await createUser("with-email-logs");
    const row = await service
      .from("email_logs")
      .insert({
        user_id: leaving.id,
        to_email: "leaving@example.test",
        subject: "Hi",
        template: "lifecycle",
      })
      .select()
      .single();
    expect(row.error).toBeNull();

    await deleteTestUser(service, leaving.id);
    users.splice(users.indexOf(leaving), 1);

    const after = await service.from("email_logs").select().eq("id", row.data.id).single();
    expect(after.data).toEqual({ ...row.data, user_id: null });
  });

  it("refuses storage writes and activity from a deactivated user", async () => {
    const paused = await createUser("paused");
    const upload = (name: string) =>
      paused.client.storage
        .from("avatars")
        .upload(`${paused.id}/${name}`, new Blob(["x"], { type: "image/webp" }));
    expect((await upload("avatar.webp")).error).toBeNull();

    await setProfile(service, paused.id, {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });

    expect((await upload("another.webp")).error).not.toBeNull();
    await paused.client.storage.from("avatars").remove([`${paused.id}/avatar.webp`]);
    const kept = await service.storage.from("avatars").list(paused.id);
    expect(kept.data?.map((file) => file.name)).toEqual(["avatar.webp"]);

    expect((await paused.client.rpc("touch_user_activity")).error).toBeNull();
    const activity = await service.from("user_activity").select().eq("user_id", paused.id);
    expect(activity.data).toEqual([]);
    await service.storage.from("avatars").remove([`${paused.id}/avatar.webp`]);
  });

  it("refuses an unsigned upload to the private bucket", async () => {
    const { error } = await first.client.storage
      .from("files")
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

  it("refuses an owner who was demoted while they waited to demote the other", async () => {
    const demotion = commitOnceSomeoneWaits(`
      select 1 from public.organizations where id = '${orgId}' for no key update;
      update public.organization_members set org_role = 'member'
      where organization_id = '${orgId}' and user_id = '${second.id}'
    `);
    const [late] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() =>
        second.client.rpc("update_member_role", {
          p_user_id: first.id,
          p_new_role: "member",
          p_org_id: orgId,
          p_expected_role: "owner",
        }),
      ),
      demotion,
    ]);
    expect(late.error?.code).toBe(DENIED);
    expect(await orgRoleOf(service, orgId, first.id)).toBe("owner");
  });

  describe("an organization with members keeps an owner", () => {
    const refusal = { code: NEEDS_OWNER };
    let owner: TestPerson;
    let member: TestPerson;
    let sharedOrgId: string;

    const deactivate = (user: TestPerson) =>
      service
        .from("profiles")
        .update({ is_active: false, deactivated_at: new Date().toISOString() })
        .eq("id", user.id);

    async function isActive(user: TestPerson) {
      const { data } = await service.from("profiles").select("is_active").eq("id", user.id);
      return data?.[0]?.is_active;
    }

    beforeAll(async () => {
      owner = await createUser("owner");
      member = await createUser("member");
      sharedOrgId = await ownOrganizationId(owner.client);
      await setMembership(service, sharedOrgId, member.id, "member");
    });

    it("refuses to delete its only owner while a deactivated member could come back", async () => {
      expect((await deactivate(member)).error).toBeNull();
      expect((await service.from("profiles").delete().eq("id", owner.id)).error).toMatchObject(
        refusal,
      );
      expect((await deactivate(owner)).error).toBeNull();
      expect((await service.from("profiles").delete().eq("id", owner.id)).error).toMatchObject(
        refusal,
      );
      await setProfile(service, owner.id, { is_active: true, deactivated_at: null });
      await setProfile(service, member.id, { is_active: true, deactivated_at: null });
    });

    it("keeps the last owner whose deactivation waited for that of another", async () => {
      const third = await createUser("third");
      await setMembership(service, sharedOrgId, third.id, "owner");
      const otherDeactivation = commitOnceSomeoneWaits(`
        set local app.bypass_columns = 'is_active,deactivated_at';
        update public.profiles set is_active = false, deactivated_at = now() where id = '${third.id}'
      `);
      const [late] = await Promise.all([
        vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => deactivate(owner)),
        otherDeactivation,
      ]);
      expect(late.error).toMatchObject(refusal);
      expect(await isActive(owner)).toBe(true);
    });
  });
});
