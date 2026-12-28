import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "@/tests/utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

it.skipIf(!RUN)("the session of a person carries their app role (integration)", async () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const person = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
  const { data, error } = await person.auth.signUp({
    email: `role-claim-${randomUUID()}@example.test`,
    password: "Password123!",
  });
  if (error || !data.user) throw new Error(`signUp failed: ${error?.message}`);
  const roleInTheSession = async () => (await person.auth.getClaims()).data?.claims.app_role;

  try {
    expect(await roleInTheSession()).toBe("standard");
    const promoted = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", data.user.id);
    expect(promoted.error).toBeNull();
    expect((await person.auth.refreshSession()).error).toBeNull();
    expect(await roleInTheSession()).toBe("admin");
  } finally {
    await deleteTestUser(service, data.user.id);
  }
});
