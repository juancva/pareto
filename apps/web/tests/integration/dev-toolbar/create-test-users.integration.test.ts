import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  PENDING_INVITATION_CODE,
  TEST_ORGANIZATIONS,
  TEST_USERS,
} from "@/lib/dev-toolbar/test-users";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import {
  createMissingUsers,
  findUsersOutOfTheirCase,
  type TestUserList,
} from "../../../../../scripts/test-users-sql.mts";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const run = randomUUID();
const newPublicId = () => `org_${randomUUID().replace(/[-0]/g, "a").slice(0, 16)}`;
const addressOf = (email: string) => `${run}-${email}`;

const THE_INVITED_BEFORE_WHO_INVITES = TEST_USERS.toReversed();
const COPY_OF_THE_LIST: TestUserList = {
  users: THE_INVITED_BEFORE_WHO_INVITES.map((user) => ({ ...user, email: addressOf(user.email) })),
  organizations: {
    northwind: { ...TEST_ORGANIZATIONS.northwind, publicId: newPublicId() },
    acme: { ...TEST_ORGANIZATIONS.acme, publicId: newPublicId() },
    juniper: { ...TEST_ORGANIZATIONS.juniper, publicId: newPublicId() },
  },
  invitationCode: `${PENDING_INVITATION_CODE}-${run}`,
};
const SOFIA = addressOf("invited@example.test");
const organizationIds = Object.values(COPY_OF_THE_LIST.organizations)
  .map(({ publicId }) => `'${publicId}'`)
  .join();

const create = () => runSqlLocally(createMissingUsers(COPY_OF_THE_LIST));
const outOfTheirCase = () =>
  runSqlLocally(`${findUsersOutOfTheirCase(COPY_OF_THE_LIST)} ORDER BY 1`)
    .split("\n")
    .filter(Boolean);
const everyRow = () =>
  runSqlLocally(`
    select to_jsonb(u) from auth.users u where email like '${run}%' order by email;
    select to_jsonb(p) from profiles p where email like '${run}%' order by email;
    select to_jsonb(i) from organization_invitations i where email like '${run}%' order by id;
    select to_jsonb(o) from organizations o where public_id in (${organizationIds}) order by id;
    select to_jsonb(m) from organization_members m
      join organizations o on o.id = m.organization_id
      where o.public_id in (${organizationIds}) order by m.id`);

function outOfTheirCaseAfter(change: string): string[] {
  const printed = runSqlLocally(
    `begin; ${change}; ${findUsersOutOfTheirCase(COPY_OF_THE_LIST)}; rollback;`,
  );
  return printed.split("\n").filter((line) => line.endsWith("|f"));
}
const idOf = (email: string) => `(select id from profiles where email = '${addressOf(email)}')`;

async function signInAs(email: string) {
  const link = await serviceClient().auth.admin.generateLink({ type: "recovery", email });
  if (link.error) throw link.error;
  const client = visitorClient();
  const { error } = await client.auth.verifyOtp({
    type: "recovery",
    token_hash: link.data.properties.hashed_token,
  });
  if (error) throw error;
  return client;
}

describe.skipIf(!RUN)("the test users of a preview (integration)", () => {
  beforeAll(() => {
    expect(outOfTheirCase()).toHaveLength(TEST_USERS.length);
    create();
  });
  afterAll(async () => {
    runSqlLocally(`delete from organizations where public_id in (${organizationIds})`);
    const ids = runSqlLocally(`select id from auth.users where email like '${run}%'`).split("\n");
    for (const id of ids) await deleteTestUser(serviceClient(), id);
  });

  it("finds every listed user in the case that supabase/seed.sql gives after pnpm supabase:reset", () => {
    expect(runSqlLocally(findUsersOutOfTheirCase())).toBe("");
  });

  it("creates each user in its case, and a second run changes nothing", () => {
    expect(outOfTheirCase()).toEqual([]);
    const before = everyRow();
    create();
    expect(everyRow()).toBe(before);
  });

  it.each(TEST_USERS)("signs in as $firstName, or the app refuses", async (user) => {
    const client = await signInAs(addressOf(user.email));
    const actor = await client.rpc("get_my_actor_id");
    expect(actor.error).toBeNull();
    expect(actor.data === null).toBe(user.isDeactivated ?? false);

    const belongsTo = user.isDeactivated ? [] : user.memberships;
    const organizations = await client.rpc("get_my_organizations");
    expect(organizations.data).toHaveLength(belongsTo.length);
    expect(organizations.data).toEqual(
      expect.arrayContaining(
        belongsTo.map(({ organization, orgRole }) =>
          expect.objectContaining({
            name: TEST_ORGANIZATIONS[organization].name,
            org_role: orgRole,
          }),
        ),
      ),
    );
  });

  it.each([
    ["another address", `email = '${addressOf("another@example.test")}'`],
    ["another role", "org_role = 'admin'"],
    [
      "another organization",
      `invited_by = ${idOf("owner@example.test")}, organization_id = (
        select id from organizations where public_id = '${COPY_OF_THE_LIST.organizations.acme.publicId}'
      )`,
    ],
  ])("names the invited user when her invitation is for %s", (_what, change) => {
    const sent = `update organization_invitations set ${change} where email = '${SOFIA}'`;
    expect(outOfTheirCaseAfter(sent)).toEqual([`${SOFIA}|f`]);
  });

  it("names the owner of the empty organization when somebody else is in it", () => {
    const joined = `insert into organization_members (organization_id, user_id, org_role)
      select id, ${idOf("member@example.test")}, 'member' from organizations
      where public_id = '${COPY_OF_THE_LIST.organizations.juniper.publicId}'`;
    expect(outOfTheirCaseAfter(joined)).toContain(`${addressOf("owner-empty@example.test")}|f`);
  });

  it("creates nobody when there is no owner to send the invitation", () => {
    const email = addressOf("alone@example.test");
    const users = COPY_OF_THE_LIST.users
      .filter(({ invitation }) => invitation)
      .map((user) => ({ ...user, email }));
    const northwind = { ...TEST_ORGANIZATIONS.northwind, publicId: newPublicId() };
    const organizations = { ...COPY_OF_THE_LIST.organizations, northwind };
    expect(() =>
      runSqlLocally(createMissingUsers({ ...COPY_OF_THE_LIST, users, organizations })),
    ).toThrow(`Nobody can invite ${email}`);
    expect(runSqlLocally(`select count(*) from auth.users where email = '${email}'`)).toBe("0");
  });

  it("gives each user a password of its own that is not the one of the seed", () => {
    const password = /extensions\.crypt\((.+), extensions\.gen_salt/.exec(
      createMissingUsers(),
    )?.[1];
    expect(runSqlLocally(`select count(distinct ${password}) from generate_series(1, 3)`)).toBe(
      "3",
    );
    expect(
      runSqlLocally(`
        select count(distinct encrypted_password),
          count(*) filter (where encrypted_password = extensions.crypt('Password123!', encrypted_password))
        from auth.users where email like '${run}%'`),
    ).toBe(`${TEST_USERS.length}|0`);
  });

  it("names the invited user once she accepts, and leaves her as she is", async () => {
    const accepted = await (
      await signInAs(SOFIA)
    ).rpc("answer_my_invitation", { p_code: COPY_OF_THE_LIST.invitationCode, p_accept: true });
    expect(accepted.error).toBeNull();
    expect(outOfTheirCase()).toEqual([`${SOFIA}|f`]);

    const before = everyRow();
    create();
    expect(everyRow()).toBe(before);
  });
});
