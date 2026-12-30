import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("an App Role gained by an invitation (integration)", () => {
  const service = serviceClient();
  let person: TestPerson;
  let publicId: string;

  const profile = async () => {
    const { data, error } = await service
      .from("profiles")
      .select("app_role, updated_at")
      .eq("id", person.id)
      .single();
    if (error) throw error;
    return data;
  };
  const roleChanges = async () => {
    const { data, error } = await service
      .from("audit_logs")
      .select("user_id, entity_type, before_data, after_data")
      .eq("action", "user.role_changed")
      .eq("entity_id", publicId);
    if (error) throw error;
    return data;
  };
  const acceptAdmin = (invitationId: string, userId = person.id) =>
    runSqlLocally(
      `select identity_private.change_app_role('${person.id}', '${userId}', 'admin', '${invitationId}')`,
    );
  const newLink = async () => {
    const { data, error } = await service.auth.admin.generateLink({
      type: "recovery",
      email: person.email,
    });
    if (error) throw error;
    return data.properties.hashed_token;
  };
  const open = (token_hash: string) =>
    visitorClient().auth.verifyOtp({ type: "recovery", token_hash });

  beforeAll(async () => {
    person = await createSignedInPerson(service, "app-role-change");
    publicId = await publicIdOf(service, "profiles", person.id);
  });

  beforeEach(() => setProfile(service, person.id, { app_role: "standard" }));

  afterAll(() => deleteTestColleagues(service, [person?.id]));

  it("names who accepted, points to the invitation and cancels the pending links", async () => {
    const link = await newLink();
    const invitationId = randomUUID();

    acceptAdmin(invitationId);

    expect((await profile()).app_role).toBe("admin");
    expect(await roleChanges()).toEqual([
      {
        user_id: person.id,
        entity_type: "user",
        before_data: { app_role: "standard" },
        after_data: { app_role: "admin", invitation_id: invitationId },
      },
    ]);
    expect((await open(link)).error?.code).toBe("otp_expired");
  });

  it("changes nothing for a person who already has the role", async () => {
    await setProfile(service, person.id, { app_role: "admin" });
    const before = { profile: await profile(), roleChanges: await roleChanges() };
    const link = await newLink();

    acceptAdmin(randomUUID());

    expect({ profile: await profile(), roleChanges: await roleChanges() }).toEqual(before);
    expect((await open(link)).error).toBeNull();
  });

  it("fails for a person who does not exist", () => {
    expect(() => acceptAdmin(randomUUID(), randomUUID())).toThrow("query returned no rows");
  });
});
