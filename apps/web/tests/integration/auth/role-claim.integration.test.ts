import { expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

it.skipIf(!RUN)("the session of a person carries their app role (integration)", async () => {
  const service = serviceClient();
  const { id, client } = await createSignedInPerson(service, "role-claim");
  const roleInTheSession = async () => (await client.auth.getClaims()).data?.claims.app_role;

  try {
    expect(await roleInTheSession()).toBe("standard");
    const promoted = await service.from("profiles").update({ app_role: "admin" }).eq("id", id);
    expect(promoted.error).toBeNull();
    expect((await client.auth.refreshSession()).error).toBeNull();
    expect(await roleInTheSession()).toBe("admin");
  } finally {
    await deleteTestUser(service, id);
  }
});
