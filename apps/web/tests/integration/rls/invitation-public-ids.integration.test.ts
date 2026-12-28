// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { OrgRole } from "@repo/types/auth";
import { getEmailLink } from "../../e2e/auth/helpers/mailpit";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const TIMEOUT_MS = 60_000;

const chooseOutput = (output: string) =>
  runSqlLocally(`do $$ begin
    while identity_private.fill_profile_public_ids() + identity_private.fill_organization_public_ids() > 0
    loop null; end loop;
    perform identity_private.set_public_id_output('${output}');
  end $$`);

describe.skipIf(!RUN)("an invitation that names its organization by ID (integration)", () => {
  const service = createClient(
    suiteAddress("SUPABASE_URL"),
    process.env.SUPABASE_SERVICE_ROLE_KEY || "unset",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const people = {} as Record<"owner" | "admin" | "member" | "revoked" | "unrelated", TestPerson>;
  let acme: string;
  let publicId: string;

  beforeAll(async () => {
    acme = await createOrganization(service, "Acme");
    const { data } = await service
      .from("organizations")
      .select("public_id")
      .eq("id", acme)
      .single();
    publicId = data?.public_id;
    for (const name of ["owner", "admin", "member", "revoked", "unrelated"] as const) {
      people[name] = await createSignedInPerson(service, `invite-${name}`);
    }
    const roles: [keyof typeof people, OrgRole][] = [
      ["owner", "owner"],
      ["admin", "admin"],
      ["member", "member"],
      ["revoked", "admin"],
    ];
    for (const [name, role] of roles) await setMembership(service, acme, people[name].id, role);
  }, TIMEOUT_MS);

  afterEach(() => {
    runSqlLocally("delete from public.app_settings where key = 'public_id_output'");
  });

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    );
    await service.from("organizations").delete().eq("id", acme);
  });

  const waysToWrite = () => [publicId, acme, `org_${acme}`];

  async function invite(client: SupabaseClient, organization_id: string, email: string) {
    const { data, error } = await client.functions.invoke("send-organization-invitation", {
      body: { organization_id, email, org_role: "member" },
    });
    if (!error) return { status: 200, data: data.data };
    const answer = await error.context.json();
    return { status: error.context.status, code: answer.error?.code };
  }

  const invitationsTo = async (email: string) => {
    const { data, error } = await service
      .from("organization_invitations")
      .select("id, organization_id")
      .eq("email", email);
    if (error) throw new Error(`reading the invitations failed: ${error.message}`);
    return data;
  };

  it.each(["owner", "admin"] as const)(
    "reaches the same organization however an %s writes it, and the emailed code opens it",
    async (name) => {
      for (const organizationId of waysToWrite()) {
        const email = `guest-${randomUUID()}@example.test`;
        const since = new Date();
        const { status, data } = await invite(people[name].client, organizationId, email);
        expect(status).toBe(200);
        const [saved] = await invitationsTo(email);
        expect(saved?.organization_id).toBe(acme);
        expect(data).toEqual({ id: `invite_${saved?.id}`, organization_id: `org_${acme}` });

        const link = new URL(
          await getEmailLink(email, {
            since,
            linkPattern: /https?:\/\/[^"\s]+\/invitation\?token=[0-9a-f]+/,
          }),
        );
        expect([...link.searchParams.keys()]).toEqual(["token"]);
        expect(link.searchParams.get("token")).toMatch(/^[0-9a-f]{64}$/);
      }
    },
    TIMEOUT_MS,
  );

  it(
    "answers in the format the operator chose from the next request on",
    async () => {
      for (const [output, written] of [
        ["compact", publicId],
        ["uuid", acme],
        ["prefixed_uuid", `org_${acme}`],
      ] as const) {
        chooseOutput(output);
        const email = `guest-${randomUUID()}@example.test`;
        const { data } = await invite(people.owner.client, publicId, email);
        expect(data.organization_id).toBe(written);
        expect(data.id).toMatch(/^invite_[0-9a-f-]{36}$/);
      }
    },
    TIMEOUT_MS,
  );

  it(
    "gives everyone who may not invite one answer, and saves nothing",
    async () => {
      const { error } = await service
        .from("organization_members")
        .update({ deleted_at: new Date().toISOString() })
        .match({ user_id: people.revoked.id, organization_id: acme });
      expect(error).toBeNull();

      const email = `nobody-${randomUUID()}@example.test`;
      const refused = { status: 403, code: "42501" };
      const missing = ["org_1111111111111111", randomUUID(), `org_${randomUUID()}`];
      for (const name of ["member", "revoked", "unrelated"] as const) {
        for (const organizationId of [...waysToWrite(), ...missing]) {
          expect(await invite(people[name].client, organizationId, email)).toEqual(refused);
        }
      }
      expect(await invitationsTo(email)).toEqual([]);
    },
    TIMEOUT_MS,
  );

  it("refuses an ID of another kind or a damaged one", async () => {
    const email = `nobody-${randomUUID()}@example.test`;
    const wrong = [
      publicId.replace("org_", "user_"),
      `user_${acme}`,
      `invite_${acme}`,
      publicId.slice(0, -1),
      `${publicId}1`,
      `org_${acme.toUpperCase()}`,
      "Acme",
    ];
    for (const organizationId of wrong) {
      expect(await invite(people.owner.client, organizationId, email)).toEqual({
        status: 400,
        code: "22023",
      });
    }
    expect(await invitationsTo(email)).toEqual([]);
  });
});
