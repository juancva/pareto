import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

describe.skipIf(!RUN)("the login that an admin may change (integration)", () => {
  const service = serviceClient();
  const people = {} as Record<"admin" | "otherAdmin" | "standard", TestPerson>;

  beforeAll(async () => {
    for (const name of ["admin", "otherAdmin", "standard"] as const) {
      people[name] = await createSignedInPerson(service, `login-${name.toLowerCase()}`);
    }
    await setProfile(service, people.admin.id, { app_role: "admin" });
    await setProfile(service, people.otherAdmin.id, { app_role: "admin" });
  });

  afterAll(() =>
    deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    ),
  );

  const askFor = (actorId: string, userId: string, expected?: string) =>
    service.rpc("get_supabase_login_subject", {
      p_actor_id: actorId,
      p_user_id: userId,
      p_expected_updated_at: expected,
    });

  it("is the one of a standard user whose data did not change", async () => {
    const { admin, standard } = people;
    const version = runSqlLocally(
      `select updated_at from public.profiles where id = '${standard.id}'`,
    );
    for (const expected of [undefined, version]) {
      const { data, error } = await askFor(admin.id, standard.id, expected);
      expect(error).toBeNull();
      expect(data).toEqual([{ subject: expect.any(String), email: standard.email }]);
    }
    const stale = await askFor(admin.id, standard.id, "2001-01-01T00:00:00Z");
    expect(stale.error?.code).toBe("40001");
  });

  it("is never their own, the one of another admin or of nobody", async () => {
    const { admin, otherAdmin } = people;
    expect((await askFor(admin.id, admin.id)).error?.code).toBe("ACC01");
    expect((await askFor(admin.id, otherAdmin.id)).error?.code).toBe("ACC02");
    expect((await askFor(admin.id, UNKNOWN_ID)).error?.code).toBe("P0002");
  });

  it("is refused to an actor who is not an admin, and to a session", async () => {
    const { admin, standard, otherAdmin } = people;
    expect((await askFor(standard.id, otherAdmin.id)).error?.code).toBe("42501");
    const { error } = await admin.client.rpc("get_supabase_login_subject", {
      p_actor_id: admin.id,
      p_user_id: standard.id,
    });
    expect(error?.code).toBe("42501");
  });
});
