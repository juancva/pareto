// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { OrgRole } from "@repo/types/auth";
import { getEmailLink } from "../../e2e/auth/helpers/mailpit";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const TIMEOUT_MS = 60_000;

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
    publicId = await publicIdOf(service, "organizations", acme);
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

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    );
    await service.from("organizations").delete().eq("id", acme);
  });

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
    "reaches the organization when an %s writes its ID, and the emailed code opens it",
    async (name) => {
      const email = `guest-${randomUUID()}@example.test`;
      const since = new Date();
      const { status, data } = await invite(people[name].client, publicId, email);
      expect(status).toBe(200);
      const [saved] = await invitationsTo(email);
      expect(saved?.organization_id).toBe(acme);
      expect(data).toEqual({ id: saved?.id, organization_id: publicId });

      const link = new URL(
        await getEmailLink(email, {
          since,
          linkPattern: /https?:\/\/[^"\s]+\/invitation\?token=[0-9a-f]+/,
        }),
      );
      expect([...link.searchParams.keys()]).toEqual(["token"]);
      expect(link.searchParams.get("token")).toMatch(/^[0-9a-f]{64}$/);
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
      for (const name of ["member", "revoked", "unrelated"] as const) {
        for (const organizationId of [publicId, "org_1111111111111111"]) {
          expect(await invite(people[name].client, organizationId, email)).toEqual(refused);
        }
      }
      expect(await invitationsTo(email)).toEqual([]);
    },
    TIMEOUT_MS,
  );

  it("gives an owner the same answer for the UUID, another kind of ID or a damaged one", async () => {
    const email = `nobody-${randomUUID()}@example.test`;
    const wrong = [acme, publicId.replace("org_", "user_"), publicId.slice(0, -1), "Acme"];
    for (const organizationId of wrong) {
      expect(await invite(people.owner.client, organizationId, email)).toEqual({
        status: 403,
        code: "42501",
      });
    }
    expect(await invitationsTo(email)).toEqual([]);
  });
});
