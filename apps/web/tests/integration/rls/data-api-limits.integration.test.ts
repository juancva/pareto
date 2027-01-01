import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { holdInTransaction, runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "@/tests/utils/suite-address";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const WRITES_PER_MINUTE = 100;
const WRITES_PER_HOUR = 1000;
const CALLS_AT_ONCE = 8;

interface Answer {
  status: number;
  retryAfter: string | null;
  body: { code?: string; details?: string; updated_at?: string };
}

const PASSES = { status: 200, retryAfter: null };
const refusedFor = (seconds: string) => ({
  status: 429,
  retryAfter: seconds,
  body: { code: "rate_limit_exceeded", details: seconds },
});

function secondsToWaitIn(answer: Answer): number {
  expect(answer).toMatchObject(refusedFor(String(answer.retryAfter)));
  return Number(answer.retryAfter);
}

describe.skipIf(!RUN)("the limits of each person on the Data API (integration)", () => {
  const service = serviceClient();
  const userIds: string[] = [];
  const organizationIds: string[] = [];

  afterAll(async () => {
    await deleteTestColleagues(service, userIds);
    await service.from("organizations").delete().in("id", organizationIds).throwOnError();
  });

  async function createOwner(label: string) {
    const person = await createSignedInPerson(service, `limits-${label}`);
    userIds.push(person.id);
    const organizationId = await createOrganization(service, `Harbor ${randomUUID()}`);
    organizationIds.push(organizationId);
    await setMembership(service, organizationId, person.id, "owner");
    const { data: created } = await service
      .from("organizations")
      .select("updated_at")
      .eq("id", organizationId)
      .single();
    const { data: signedIn } = await person.client.auth.getSession();
    let version = created!.updated_at as string;

    async function call(name: string, args: object = {}): Promise<Answer> {
      const response = await fetch(`${suiteAddress("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: {
          apikey: process.env.SUPABASE_PUBLISHABLE_KEY!,
          authorization: `Bearer ${signedIn.session!.access_token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(args),
      });
      const retryAfter = response.headers.get("retry-after");
      return { status: response.status, retryAfter, body: await response.json() };
    }

    return {
      subject: signedIn.session!.user.id,
      read: () => call("get_my_organizations"),
      async write(): Promise<Answer> {
        const answer = await call("update_organization_name", {
          p_org_id: organizationId,
          p_name: `Harbor ${randomUUID()}`,
          p_expected_updated_at: version,
        });
        version = answer.body.updated_at ?? version;
        return answer;
      },
      async savedRows(): Promise<number | null> {
        const { count, error } = await service
          .from("audit_logs")
          .select("*", { count: "exact", head: true })
          .match({ action: "organization.renamed", actor_id: person.id });
        if (error) throw error;
        return count;
      },
    };
  }

  type Owner = Awaited<ReturnType<typeof createOwner>>;

  const alreadyWrote = (
    { subject }: Owner,
    minute: { writes: number; ago: string },
    hour: { writes: number; ago: string },
  ) =>
    runSqlLocally(`
      insert into api_gate.write_counts values (
        '${subject}',
        now() - interval '${minute.ago}', ${minute.writes},
        now() - interval '${hour.ago}', ${hour.writes}
      )
      on conflict (subject) do update set
        minute_started_at = excluded.minute_started_at,
        writes_in_minute = excluded.writes_in_minute,
        hour_started_at = excluded.hour_started_at,
        writes_in_hour = excluded.writes_in_hour
    `);

  const letPass = ({ subject }: Owner, window: "minute" | "hour") =>
    runSqlLocally(`
      update api_gate.write_counts
      set ${window}_started_at = ${window}_started_at - interval '1 ${window}'
      where subject = '${subject}'
    `);

  const reachTheLimitOf = ({ subject }: Owner, window: "minute" | "hour") =>
    runSqlLocally(`
      update api_gate.write_counts
      set writes_in_${window} = ${window === "minute" ? WRITES_PER_MINUTE : WRITES_PER_HOUR}
      where subject = '${subject}'
    `);

  const takeSlots = ({ subject }: Owner, slots: number) =>
    holdInTransaction(`
      select pg_advisory_xact_lock(hashtextextended('api_call:${subject}', slot))
      from generate_series(1, ${slots}) slot
    `);

  it("saves 100 writes in a minute and refuses the next one, only for that person", async () => {
    const owner = await createOwner("minute");
    const other = await createOwner("minute-other");
    const statuses: number[] = [];
    for (let sent = 0; sent < WRITES_PER_MINUTE; sent++)
      statuses.push((await owner.write()).status);
    expect(new Set(statuses)).toEqual(new Set([200]));

    const seconds = secondsToWaitIn(await owner.write());
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(60);
    expect(await owner.savedRows()).toBe(WRITES_PER_MINUTE);
    expect(await owner.read()).toMatchObject(PASSES);
    expect(await other.write()).toMatchObject(PASSES);

    letPass(owner, "minute");
    expect(await owner.write()).toMatchObject(PASSES);
    expect(await owner.savedRows()).toBe(WRITES_PER_MINUTE + 1);

    reachTheLimitOf(owner, "minute");
    expect(secondsToWaitIn(await owner.write())).toBeGreaterThan(30);
  });

  it("saves 1,000 writes in an hour and refuses the next one until the hour is over", async () => {
    const owner = await createOwner("hour");
    alreadyWrote(
      owner,
      { writes: 0, ago: "0" },
      { writes: WRITES_PER_HOUR - 1, ago: "30 minutes" },
    );
    expect(await owner.write()).toMatchObject(PASSES);

    const seconds = secondsToWaitIn(await owner.write());
    expect(seconds).toBeGreaterThan(29 * 60);
    expect(seconds).toBeLessThanOrEqual(30 * 60);
    expect(await owner.savedRows()).toBe(1);

    letPass(owner, "hour");
    expect(await owner.write()).toMatchObject(PASSES);

    reachTheLimitOf(owner, "hour");
    expect(secondsToWaitIn(await owner.write())).toBeGreaterThan(59 * 60);
  });

  it("asks to wait for the later of the two limits", async () => {
    const owner = await createOwner("both");
    alreadyWrote(
      owner,
      { writes: WRITES_PER_MINUTE, ago: "0" },
      { writes: WRITES_PER_HOUR, ago: "59 minutes 50 seconds" },
    );
    const seconds = secondsToWaitIn(await owner.write());
    expect(seconds).toBeGreaterThan(30);
    expect(seconds).toBeLessThanOrEqual(60);
  });

  it("gives no role of the API any permission on the counts", () => {
    const allowed = runSqlLocally(`
      select rolname from pg_roles
      where rolname in ('anon', 'authenticated', 'service_role', 'authenticator')
        and (
          has_any_column_privilege(oid, 'api_gate.write_counts', 'select, insert, update, references')
          or has_table_privilege(oid, 'api_gate.write_counts', 'delete, truncate, trigger, maintain')
        )
    `);
    expect(allowed).toBe("");
  });

  it("answers 8 calls of a person at once and refuses the next one, a read too", async () => {
    const owner = await createOwner("at-once");
    const other = await createOwner("at-once-other");

    const releaseSeven = await takeSlots(owner, CALLS_AT_ONCE - 1);
    expect(await owner.read()).toMatchObject(PASSES);
    await releaseSeven();

    const releaseAll = await takeSlots(owner, CALLS_AT_ONCE);
    expect(await owner.read()).toMatchObject(refusedFor("1"));
    expect(await owner.write()).toMatchObject(refusedFor("1"));
    expect(await other.read()).toMatchObject(PASSES);
    await releaseAll();

    expect(await owner.read()).toMatchObject(PASSES);
  });
});
