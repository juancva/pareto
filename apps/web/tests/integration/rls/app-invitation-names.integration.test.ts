import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("the name in an invitation to the app (integration)", () => {
  const service = serviceClient();
  const userIds: string[] = [];
  let admin: TestPerson;

  async function createPerson(label: string, email?: string): Promise<TestPerson> {
    const person = await createSignedInPerson(service, label, email);
    userIds.push(person.id);
    return person;
  }

  beforeAll(async () => {
    admin = await createPerson("app-admin");
    await setProfile(service, admin.id, { app_role: "admin" });
  });

  afterAll(async () => {
    runSqlLocally(`delete from public.app_invitations where invited_by = '${admin.id}'`);
    await deleteTestColleagues(service, userIds);
  });

  const inviteNamed = (email: string, first: string, last: string) =>
    admin.client.rpc("invite_to_app", {
      p_email: email,
      p_app_role: "standard",
      p_first_name: first,
      p_last_name: last,
    });
  const list = (search: string) => admin.client.rpc("get_app_invitations", { p_search: search });
  const answer = (guest: TestPerson, code: string, accepts = true) =>
    guest.client.rpc("answer_my_invitation", { p_code: code, p_accept: accepts });

  it("gives its name on acceptance to a Profile without one, and never replaces a name", async () => {
    type Names = { first_name: string | null; last_name: string | null };
    const nameAfter = async (names: Names, accepts: boolean) => {
      const email = `guest-${randomUUID()}@example.test`;
      const { data } = await inviteNamed(email, "Ana", "Ruiz");
      const guest = await createPerson("guest", email);
      await setProfile(service, guest.id, names);
      expect((await answer(guest, (data as { code: string }).code, accepts)).error).toBeNull();
      return (await guest.client.rpc("get_my_profile")).data;
    };
    const unnamed = { first_name: null, last_name: null };
    expect(await nameAfter(unnamed, true)).toMatchObject({ first_name: "Ana", last_name: "Ruiz" });
    expect(await nameAfter(unnamed, false)).toMatchObject(unnamed);
    for (const named of [
      { first_name: "Grace", last_name: null },
      { first_name: null, last_name: "Hopper" },
    ]) {
      expect(await nameAfter(named, true)).toMatchObject(named);
    }
  });

  it("are found by the name that the App Admin wrote, without accents or capitals", async () => {
    const [email, last_name] = [
      `named-${randomUUID()}@example.test`,
      `Ruíz ${randomUUID().slice(0, 8)}`,
    ];
    await inviteNamed(email, " Ana ", last_name);
    const found = await list(`ana ${last_name.replace("í", "i")}`);
    expect(found.data.data).toMatchObject([{ email, first_name: "Ana", last_name }]);
  });

  it("takes an empty name as none, and refuses one that a Profile could not have", async () => {
    const email = `guest-${randomUUID()}@example.test`;
    expect((await inviteNamed(email, "A", "Ruiz")).error?.code).toBe("22023");
    expect((await inviteNamed(email, "Ana", "x".repeat(101))).error?.code).toBe("22023");
    expect((await inviteNamed(email, "  ", "")).error).toBeNull();
    const { data } = await list(email);
    expect(data.data).toMatchObject([{ first_name: null, last_name: null }]);
  });
});
