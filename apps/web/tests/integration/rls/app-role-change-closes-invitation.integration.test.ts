import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const CLOSED = "INV01";

describe.skipIf(!RUN)("an App Invitation older than the last role change (integration)", () => {
  const service = serviceClient();
  const userIds: string[] = [];
  let admin: TestPerson;
  let guest: TestPerson;

  async function createPerson(label: string) {
    const person = await createSignedInPerson(service, label);
    userIds.push(person.id);
    return person;
  }

  beforeAll(async () => {
    admin = await createPerson("inviter");
    await setProfile(service, admin.id, { app_role: "admin" });
  });

  beforeEach(async () => {
    guest = await createPerson("former-admin");
  });

  afterAll(async () => {
    runSqlLocally(`delete from public.app_invitations where invited_by = '${admin.id}'`);
    await deleteTestColleagues(service, userIds);
  });

  async function inviteAsAdmin(email: string) {
    const { data, error } = await admin.client.rpc("invite_to_app", {
      p_email: email,
      p_app_role: "admin",
    });
    if (error) throw new Error(`invite failed: ${error.message}`);
    return data as { id: string; code: string };
  }

  async function moveTo(email: string) {
    const { error } = await service.auth.admin.updateUserById(guest.id, { email });
    expect(error).toBeNull();
  }

  const raiseAndLower = () => `
    select private.change_app_role(null, '${guest.id}', 'admin');
    select private.change_app_role(null, '${guest.id}', 'standard')`;

  const accept = (p_code: string) =>
    guest.client.rpc("answer_my_invitation", { p_code, p_accept: true });

  async function expectClosed(answer: PromiseLike<{ error: { code: string } | null }>) {
    expect((await answer).error?.code).toBe(CLOSED);
    const { data } = await service.from("profiles").select("app_role").eq("id", guest.id).single();
    expect(data?.app_role).toBe("standard");
  }

  it("does not raise again a person whose role was changed and changed back", async () => {
    const email = `moved-${randomUUID()}@example.test`;
    const { code } = await inviteAsAdmin(email);
    runSqlLocally(raiseAndLower());
    await moveTo(email);
    expect((await guest.client.rpc("get_my_invitation", { p_code: code })).error).toBeNull();
    await expectClosed(accept(code));
  });

  it("sees a role change that commits while the acceptance waits", async () => {
    const email = `waiting-${randomUUID()}@example.test`;
    const { id, code } = await inviteAsAdmin(email);
    await moveTo(email);
    const change = commitOnceSomeoneWaits(
      `select 1 from public.profiles where id = '${guest.id}' for no key update`,
      `${raiseAndLower()};
       update public.app_invitations set revoked_at = null where id = '${id}'`,
    );
    await vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 });
    await Promise.all([expectClosed(accept(code)), change]);
  });

  it("keeps the time of that change out of reach of other functions", () => {
    const forget = `update public.profiles set app_role_changed_at = now() where id = '${guest.id}'`;
    expect(() => runSqlLocally(forget)).toThrow("Cannot change app_role_changed_at");
  });
});
