import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const RUN_ID = randomUUID();

describe.skipIf(!RUN)("how long invitations to the app are kept (integration)", () => {
  const service = serviceClient();
  const addressOf = (name: string) => `${name}-${RUN_ID}@example.test`;
  const forgetSends = () =>
    runSqlLocally(`delete from public.app_invitations where email like '${addressOf("%")}'`);
  const runScheduledPurge = () =>
    runSqlLocally(
      runSqlLocally(
        "select command from cron.job where jobname = 'purge-app-invitations' and active",
      ),
    );
  let admin: TestPerson;

  beforeAll(async () => {
    admin = await createSignedInPerson(service, "app-admin");
    await setProfile(service, admin.id, { app_role: "admin" });
  });

  afterAll(async () => {
    forgetSends();
    await deleteTestColleagues(service, [admin?.id]);
  });

  it("forgets them 90 days after they were answered, withdrawn or expired", async () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    const invitations = {
      "recent-expiry": { expires_at: daysAgo(89) },
      "recent-answer": { expires_at: daysAgo(85), accepted_at: daysAgo(89) },
      "recent-withdrawal": { expires_at: daysAgo(85), revoked_at: daysAgo(89) },
      "old-expiry": { expires_at: daysAgo(91) },
      "old-answer": { expires_at: daysAgo(91), accepted_at: daysAgo(91) },
      "old-withdrawal": { expires_at: daysAgo(80), revoked_at: daysAgo(91) },
      "old-expiry-withdrawn-late": { expires_at: daysAgo(91), revoked_at: daysAgo(1) },
    };
    for (const [name, dates] of Object.entries(invitations)) {
      const { error } = await service.from("app_invitations").insert({
        ...dates,
        email: addressOf(name),
        app_role: "standard",
        code_hash: `\\x${randomUUID().replaceAll("-", "")}`,
      });
      expect(error).toBeNull();
    }

    expect((await admin.client.rpc("purge_app_invitations")).error?.code).toBe("42501");
    runScheduledPurge();
    const { data } = await service
      .from("app_invitations")
      .select("email")
      .like("email", addressOf("%"))
      .order("email");
    expect(data?.map(({ email }) => email)).toEqual(
      ["recent-answer", "recent-expiry", "recent-withdrawal"].map(addressOf),
    );
  });
});
