import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppRole } from "@repo/types/auth";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, orgRoleOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const DENIED = "42501";
const SIGNED_OUT = "28000";
const CLOSED = "INV01";
const FOR_ANOTHER = "INV02";
const HAS_ACCOUNT = "INV06";
const PENDING = "INV07";
const APP_LIMIT = "INV08";
const ADDRESS_LIMIT = "INV09";
const NOT_PENDING = "INV10";
const DEACTIVATED = { is_active: false, deactivated_at: new Date().toISOString() };

describe.skipIf(!RUN)("invitations to the app (integration)", () => {
  const service = serviceClient();
  const userIds: string[] = [];
  let admin: TestPerson;
  let otherAdmin: TestPerson;
  let outsider: TestPerson;

  async function createPerson(label: string, email?: string): Promise<TestPerson> {
    const person = await createSignedInPerson(service, label, email);
    userIds.push(person.id);
    return person;
  }

  async function createAdmin(label: string): Promise<TestPerson> {
    const person = await createPerson(label);
    await setProfile(service, person.id, { app_role: "admin" });
    return person;
  }

  const newAddress = (label = "guest") => `${label}-${randomUUID()}@example.test`;

  const allRows = async () => (await service.from("app_invitations").select("*")).data;
  const forgetSends = () => runSqlLocally("delete from public.app_invitations");

  beforeAll(async () => {
    [admin, otherAdmin, outsider] = await Promise.all([
      createAdmin("app-admin"),
      createAdmin("other-app-admin"),
      createPerson("outsider"),
    ]);
  });

  beforeEach(forgetSends);

  afterAll(async () => {
    forgetSends();
    await deleteTestColleagues(service, userIds);
  });

  const invite = (caller: TestPerson, email: string, appRole: string = "standard") =>
    caller.client.rpc("invite_to_app", { p_email: email, p_app_role: appRole });

  async function invited(email: string, appRole: AppRole = "standard", caller = admin) {
    const { data, error } = await invite(caller, email, appRole);
    if (error) throw new Error(`invite failed: ${error.message}`);
    return data as { id: string; code: string };
  }

  const sendAgain = (caller: TestPerson, email: string, appRole: string = "standard") =>
    caller.client.rpc("resend_app_invitation", { p_email: email, p_app_role: appRole });
  const withdraw = (caller: TestPerson, id: string) =>
    caller.client.rpc("withdraw_app_invitation", { p_invitation_id: id });
  const list = (caller: TestPerson, args: object = {}) =>
    caller.client.rpc("get_app_invitations", args);
  const forgetTheMinute = () =>
    runSqlLocally(
      "update public.app_invitations set created_at = created_at - interval '2 minutes'",
    );

  async function pendingOf(email: string) {
    const { data, error } = await list(admin, { p_search: email });
    if (error) throw error;
    return data.data as { id: string; app_role: AppRole; is_usable: boolean }[];
  }

  const read = (person: TestPerson, code: string) =>
    person.client.rpc("get_my_invitation", { p_code: code });
  const answer = (person: TestPerson, code: string, accept = true) =>
    person.client.rpc("answer_my_invitation", { p_code: code, p_accept: accept });

  async function roleOf({ id }: TestPerson): Promise<string> {
    const { data, error } = await service.from("profiles").select("app_role").eq("id", id).single();
    if (error) throw error;
    return data.app_role;
  }

  async function auditOf(invitationId: string) {
    const { data, error } = await service
      .from("audit_logs")
      .select("user_id, action, after_data")
      .or(`entity_id.eq.${invitationId},after_data->>invitation_id.eq.${invitationId}`)
      .order("created_at")
      .order("action");
    if (error) throw error;
    return data;
  }

  async function guestWith(appRole: AppRole, caller = admin) {
    const email = newAddress();
    const { id, code } = await invited(email, appRole, caller);
    return { guest: await createPerson("guest", email), id, code, email };
  }

  const pretendSent = (emails: string[], ago: string) =>
    runSqlLocally(`
      insert into public.app_invitations (email, app_role, code_hash, expires_at, revoked_at, created_at)
      values ${emails
        .map(
          (email) =>
            `('${email}', 'standard', sha256('${randomUUID()}'), now(), now(), now() - interval '${ago}')`,
        )
        .join(", ")}
    `);
  const strangers = (count: number) =>
    Array.from({ length: count }, () => `${randomUUID()}@example.test`);

  describe("inviting", () => {
    it("keeps the hash of the code, seven days and no address in the Audit Log", async () => {
      const email = newAddress();
      const { data } = await invite(admin, `  ${email.toUpperCase()} `, "admin");
      expect(data).toEqual({
        id: expect.any(String),
        email,
        code: expect.stringMatching(/^[0-9a-f]{64}$/),
        expires_at: expect.any(String),
      });
      const { data: rows } = await service.from("app_invitations").select("*").eq("email", email);
      expect(rows).toMatchObject([
        {
          app_role: "admin",
          invited_by: admin.id,
          code_hash: `\\x${createHash("sha256").update(data.code).digest("hex")}`,
        },
      ]);
      expect(JSON.stringify(rows)).not.toContain(data.code);
      const lasts = Date.parse(rows![0].expires_at) - Date.parse(rows![0].created_at);
      expect(Math.round(lasts / 60_000)).toBe(7 * 24 * 60);
      expect(await auditOf(data.id)).toEqual([
        { user_id: admin.id, action: "app_invitation.created", after_data: { app_role: "admin" } },
      ]);
    });

    it("is refused to everyone who is not an active App Admin", async () => {
      const former = await createAdmin("former-admin");
      await setProfile(service, former.id, DEACTIVATED);
      const visitor = { ...outsider, client: visitorClient() };
      const email = newAddress();
      for (const caller of [outsider, former, visitor]) {
        expect((await invite(caller, email)).error?.code).toBe(DENIED);
      }
      const { data } = await service.from("app_invitations").select("id").eq("email", email);
      expect(data).toEqual([]);
    });

    it("gives the browser no way to the table, not even to an App Admin", async () => {
      const { id } = await invited(newAddress());
      const before = await allRows();
      expect(before).toMatchObject([{ id, app_role: "standard" }]);
      const table = admin.client.from("app_invitations");
      expect((await table.select("id")).error?.code).toBe(DENIED);

      const forged = {
        email: newAddress(),
        app_role: "admin",
        invited_by: admin.id,
        code_hash: `\\x${createHash("sha256").update("chosen by the browser").digest("hex")}`,
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      };
      expect((await table.insert(forged)).error?.code).toBe(DENIED);
      expect(await allRows()).toEqual(before);
      expect((await table.update({ app_role: "admin" }).eq("id", id)).error?.code).toBe(DENIED);
      expect(await allRows()).toEqual(before);
      expect((await table.delete().eq("id", id)).error?.code).toBe(DENIED);
      expect(await allRows()).toEqual(before);
    });

    it("is refused to an App Admin without a confirmed address", async () => {
      const unconfirmed = await createAdmin("unconfirmed-admin");
      runSqlLocally(
        `update auth.users set email_confirmed_at = null where id = '${unconfirmed.id}'`,
      );
      expect((await invite(unconfirmed, newAddress())).error?.code).toBe(DENIED);
    });

    it.each([
      ["not an address", "standard"],
      ["", "standard"],
      ["ok@example.test", "owner"],
      ["Prize<ok@example.test>", "standard"],
    ])("rejects %j as %s", async (email, appRole) => {
      expect((await invite(admin, email, appRole)).error?.code).toBe("22023");
    });

    it("is refused for an address with an account, whatever its role or status", async () => {
      const deactivated = await createPerson("deactivated");
      await setProfile(service, deactivated.id, DEACTIVATED);
      for (const { email } of [outsider, otherAdmin, deactivated, admin]) {
        expect((await invite(admin, email.toUpperCase())).error?.code).toBe(HAS_ACCOUNT);
      }
    });

    it("counts a User whose login was retired as an account", async () => {
      const person = await createPerson("without-login");
      expect((await service.auth.admin.deleteUser(person.id)).error).toBeNull();
      expect((await invite(admin, person.email)).error?.code).toBe(HAS_ACCOUNT);
    });

    it("is not stopped by a sign-up that nobody confirmed", async () => {
      const email = newAddress("unconfirmed");
      const { data, error } = await service.auth.admin.createUser({
        email,
        password: "Password123!",
      });
      expect(error).toBeNull();
      userIds.push(data.user!.id);
      expect((await invite(admin, email)).error).toBeNull();
    });

    it("is refused while an invitation of the address still works, which keeps its link", async () => {
      const { guest, code, email } = await guestWith("standard");
      runSqlLocally(`update auth.users set email_confirmed_at = null where id = '${guest.id}'`);
      expect((await invite(otherAdmin, email, "admin")).error?.code).toBe(PENDING);
      runSqlLocally(`update auth.users set email_confirmed_at = now() where id = '${guest.id}'`);
      expect((await read(guest, code)).error).toBeNull();
    });

    it("replaces an invitation that no longer works, because it expired or its inviter was demoted", async () => {
      const inviter = await createAdmin("demoted-admin");
      const [expired, orphan] = [newAddress("expired"), newAddress("orphan")];
      const first = await invited(expired);
      await invited(orphan, "standard", inviter);
      await setProfile(service, inviter.id, { app_role: "standard" });
      runSqlLocally(
        `update public.app_invitations set created_at = created_at - interval '2 minutes';
         update public.app_invitations set expires_at = now() where id = '${first.id}'`,
      );
      expect((await invite(admin, expired)).error).toBeNull();
      expect((await invite(admin, orphan)).error).toBeNull();
      const { data } = await service
        .from("app_invitations")
        .select("email")
        .in("email", [expired, orphan])
        .is("revoked_at", null);
      expect(data?.map(({ email }) => email).sort()).toEqual([expired, orphan].sort());
    });
  });

  describe("the limits", () => {
    const secondsOf = async (email: string) => {
      const { error } = await invite(admin, email);
      return { code: error?.code, seconds: Number(error?.details) };
    };
    const HOUR = 3600;

    it("lets fifty go in a row, also when an Organization used up its own sends", async () => {
      const organizationId = await createOrganization(service, "Busy");
      await setMembership(service, organizationId, outsider.id, "owner");
      runSqlLocally(`
        insert into public.organization_invitations (organization_id, email, org_role, code_hash, expires_at, revoked_at)
        select '${organizationId}', gen_random_uuid() || '@example.test', 'member', sha256(gen_random_uuid()::text::bytea), now(), now()
        from generate_series(1, 20)`);
      const busy = await outsider.client.rpc("invite_to_organization", {
        p_org_id: organizationId,
        p_email: "one-more@example.test",
        p_org_role: "member",
      });
      expect(busy.error?.code).toBe("INV04");

      for (const email of strangers(50)) await invited(email);
      await service.from("organizations").delete().eq("id", organizationId);
    });

    it("stops at 500 sends in 24 hours for the whole app, until the oldest leaves", async () => {
      pretendSent(strangers(300), "25 hours");
      pretendSent(strangers(1), "22 hours");
      pretendSent(strangers(498), "1 hour");
      await invited(newAddress());
      const refused = await secondsOf(newAddress());
      expect(refused.code).toBe(APP_LIMIT);
      expect(refused.seconds).toBeGreaterThan(2 * HOUR - 60);
      expect(refused.seconds).toBeLessThanOrEqual(2 * HOUR);
    });

    it("waits one minute between two sends to one address", async () => {
      const email = newAddress();
      pretendSent([email], "40 seconds");
      const refused = await secondsOf(email);
      expect(refused.code).toBe(ADDRESS_LIMIT);
      expect(refused.seconds).toBeGreaterThan(0);
      expect(refused.seconds).toBeLessThanOrEqual(20);
      pretendSent([newAddress("another")], "40 seconds");
      expect((await invite(admin, newAddress())).error).toBeNull();
      const older = newAddress();
      pretendSent([older], "61 seconds");
      expect((await invite(admin, older)).error).toBeNull();
    });

    it("sends at most ten in 24 hours to one address, and says when the oldest leaves", async () => {
      const email = newAddress();
      const times = (count: number) => Array.from({ length: count }, () => email);
      pretendSent(times(5), "25 hours");
      pretendSent(times(1), "21 hours");
      pretendSent(times(9), "2 hours");
      const refused = await secondsOf(email);
      expect(refused.code).toBe(ADDRESS_LIMIT);
      expect(refused.seconds).toBeGreaterThan(3 * HOUR - 60);
      expect(refused.seconds).toBeLessThanOrEqual(3 * HOUR);
    });

    it("says the time that passes every limit when two apply", async () => {
      const email = newAddress();
      pretendSent([email], "30 seconds");
      pretendSent(strangers(499), "20 hours");
      const refused = await secondsOf(email);
      expect(refused.code).toBe(APP_LIMIT);
      expect(refused.seconds).toBeGreaterThan(4 * HOUR - 60);
    });

    it("never lets two admins send the 500th at the same time", async () => {
      pretendSent(strangers(499), "1 hour");
      const both = await Promise.all([
        invite(admin, newAddress()),
        invite(otherAdmin, newAddress()),
      ]);
      expect(both.map(({ error }) => error?.code).sort()).toEqual([APP_LIMIT, undefined]);
    });

    it("counts again after waiting for the send of another connection", async () => {
      pretendSent(strangers(499), "1 hour");
      const other = commitOnceSomeoneWaits(`
        select pg_advisory_xact_lock(hashtextextended('app_invitations', 0));
        insert into public.app_invitations (email, app_role, code_hash, expires_at)
        values ('${newAddress()}', 'standard', sha256('${randomUUID()}'), now())
      `);
      const [refused] = await Promise.all([
        vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => invite(admin, newAddress())),
        other,
      ]);
      expect(refused.error?.code).toBe(APP_LIMIT);
    });
  });

  describe("answering", () => {
    it("shows the offer and gives the role, with the pending links of the login cancelled", async () => {
      const { guest, id, code, email } = await guestWith("admin");
      const link = await service.auth.admin.generateLink({ type: "recovery", email });
      expect((await read(guest, code)).data).toEqual({
        app_role: "admin",
        invited_by: admin.email,
      });
      const { data, error } = await answer(guest, code);
      expect([data, error]).toEqual([null, null]);
      expect(await roleOf(guest)).toBe("admin");
      expect(await auditOf(id)).toEqual([
        { user_id: admin.id, action: "app_invitation.created", after_data: { app_role: "admin" } },
        { user_id: guest.id, action: "app_invitation.accepted", after_data: { app_role: "admin" } },
        {
          user_id: guest.id,
          action: "user.role_changed",
          after_data: { app_role: "admin", invitation_id: id },
        },
      ]);
      const { error: spent } = await visitorClient().auth.verifyOtp({
        type: "recovery",
        token_hash: link.data.properties!.hashed_token,
      });
      expect(spent?.code).toBe("otp_expired");
      expect((await guest.client.rpc("get_my_organizations")).data).toEqual([]);
      expect((await answer(guest, code)).error?.code).toBe(CLOSED);
      expect((await read(guest, code)).error?.code).toBe(CLOSED);
    });

    it("leaves its own Audit Log row when the person already has the role", async () => {
      const { guest, id, code } = await guestWith("standard");
      expect((await answer(guest, code)).error).toBeNull();
      expect(await roleOf(guest)).toBe("standard");
      expect((await auditOf(id)).map(({ action }) => action)).toEqual([
        "app_invitation.created",
        "app_invitation.accepted",
      ]);
    });

    it("never lowers the role of a person who became Admin meanwhile", async () => {
      const { guest, code } = await guestWith("standard");
      await setProfile(service, guest.id, { app_role: "admin" });
      expect((await answer(guest, code)).error).toBeNull();
      expect(await roleOf(guest)).toBe("admin");
    });

    it("closes with a refusal, which changes no role", async () => {
      const { guest, id, code } = await guestWith("admin");
      expect((await answer(guest, code, false)).error).toBeNull();
      expect(await roleOf(guest)).toBe("standard");
      expect((await auditOf(id)).at(-1)).toEqual({
        user_id: guest.id,
        action: "app_invitation.declined",
        after_data: { app_role: "admin" },
      });
      expect((await answer(guest, code)).error?.code).toBe(CLOSED);
    });

    it("needs a yes or a no", async () => {
      const { guest, code } = await guestWith("admin");
      const unclear = await guest.client.rpc("answer_my_invitation", {
        p_code: code,
        p_accept: null,
      });
      expect(unclear.error?.code).toBe("22023");
      expect(await roleOf(guest)).toBe("standard");
    });

    it("works only for the invited address, confirmed", async () => {
      const { guest, code } = await guestWith("admin");
      expect((await read(outsider, code)).error?.code).toBe(FOR_ANOTHER);
      expect((await answer(outsider, code)).error?.code).toBe(FOR_ANOTHER);
      runSqlLocally(`update auth.users set email_confirmed_at = null where id = '${guest.id}'`);
      expect((await answer(guest, code)).error?.code).toBe(FOR_ANOTHER);
      expect(await roleOf(guest)).toBe("standard");
    });

    it("is refused to a deactivated account and to a visitor", async () => {
      const { guest, code } = await guestWith("admin");
      await setProfile(service, guest.id, DEACTIVATED);
      expect((await read(guest, code)).error?.code).toBe(SIGNED_OUT);
      expect((await answer(guest, code)).error?.code).toBe(SIGNED_OUT);
      const visitor = { ...guest, client: visitorClient() };
      expect((await answer(visitor, code)).error?.code).toBe(DENIED);
      expect(await roleOf(guest)).toBe("standard");
    });

    it.each([
      [
        "the inviter was demoted",
        (id: string) => setProfile(service, id, { app_role: "standard" }),
      ],
      ["the inviter was deactivated", (id: string) => setProfile(service, id, DEACTIVATED)],
      [
        "the inviter can no longer log in",
        async (id: string) => {
          const { error } = await service.auth.admin.updateUserById(id, { ban_duration: "1h" });
          expect(error).toBeNull();
        },
      ],
      [
        "the invitation expired",
        async (id: string) =>
          void runSqlLocally(
            `update public.app_invitations set expires_at = now() where invited_by = '${id}'`,
          ),
      ],
      [
        "the invitation was withdrawn",
        async (id: string) =>
          void runSqlLocally(
            `update public.app_invitations set revoked_at = now() where invited_by = '${id}'`,
          ),
      ],
    ])("is refused when %s", async (_why, change) => {
      const inviter = await createAdmin("inviter");
      const { guest, code } = await guestWith("admin", inviter);
      await change(inviter.id);
      expect((await read(guest, code)).error?.code).toBe(CLOSED);
      expect((await answer(guest, code)).error?.code).toBe(CLOSED);
      expect(await roleOf(guest)).toBe("standard");
    });

    it("keeps each kind of invitation with its own rules for the same person", async () => {
      const organizationId = await createOrganization(service, "Acme");
      await setMembership(service, organizationId, outsider.id, "owner");
      const { guest, code } = await guestWith("admin");
      const { data: toOrganization } = await outsider.client.rpc("invite_to_organization", {
        p_org_id: organizationId,
        p_email: guest.email,
        p_org_role: "member",
      });
      expect((await answer(guest, toOrganization.code)).error).toBeNull();
      expect(await roleOf(guest)).toBe("standard");
      expect((await answer(guest, code)).error).toBeNull();
      expect(await roleOf(guest)).toBe("admin");
      expect(await orgRoleOf(service, organizationId, guest.id)).toBe("member");
      await service.from("organizations").delete().eq("id", organizationId);
    });
  });

  describe("the pending ones", () => {
    it("are read in pages, by address, without the answered and the withdrawn", async () => {
      const [first, second, third] = ["a", "b", "c"].map(newAddress);
      for (const email of [third, first, second]) await invited(email!, "admin");
      const { guest, code } = await guestWith("standard");
      await answer(guest, code);
      const gone = await invited(newAddress("aa"));
      await withdraw(admin, gone.id);

      const { data } = await list(admin, { p_page_size: 2 });
      expect(data).toEqual({
        data: [first, second].map((email) => ({
          id: expect.any(String),
          email,
          app_role: "admin",
          expires_at: expect.any(String),
          is_usable: true,
        })),
        total: 3,
        page: 1,
        page_size: 2,
        total_pages: 2,
      });
      const last = await list(admin, { p_page: 9, p_page_size: 2 });
      expect(last.data.data).toMatchObject([{ email: third }]);
      const found = await list(admin, { p_search: second!.toUpperCase() });
      expect(found.data).toMatchObject({ total: 1, data: [{ email: second }] });
    });

    it("put the exact address first, before the longer ones that contain it", async () => {
      const email = newAddress("m");
      const longer = ["a", "b", "c"].map((start) => `${start}.${email}`);
      for (const address of [...longer, email]) await invited(address);
      const { data } = await list(admin, { p_page_size: 2, p_search: ` ${email.toUpperCase()} ` });
      expect(data.total).toBe(4);
      expect(data.data).toMatchObject([{ email }, { email: longer[0] }]);
    });

    it("stop working when they expire, and while their inviter is not an active App Admin", async () => {
      const inviter = await createAdmin("inviter");
      const email = newAddress();
      const { id } = await invited(email, "standard", inviter);
      const isUsable = async () => (await pendingOf(email))[0]?.is_usable;

      await setProfile(service, inviter.id, { app_role: "standard" });
      expect(await isUsable()).toBe(false);
      await setProfile(service, inviter.id, { app_role: "admin" });
      expect(await isUsable()).toBe(true);
      await setProfile(service, inviter.id, DEACTIVATED);
      expect(await isUsable()).toBe(false);
      await setProfile(service, inviter.id, { is_active: true, deactivated_at: null });
      expect(await isUsable()).toBe(true);
      runSqlLocally(`update public.app_invitations set expires_at = now() where id = '${id}'`);
      expect(await isUsable()).toBe(false);
    });

    it("say that one works when only the login of its inviter was blocked, and it can be replaced", async () => {
      const inviter = await createAdmin("blocked-admin");
      const { guest, code, email } = await guestWith("standard", inviter);
      const blocked = await service.auth.admin.updateUserById(inviter.id, { ban_duration: "1h" });
      expect(blocked.error).toBeNull();
      expect(await pendingOf(email)).toMatchObject([{ is_usable: true }]);
      expect((await read(guest, code)).error?.code).toBe(CLOSED);

      const other = newAddress();
      await service.auth.admin.updateUserById(inviter.id, { ban_duration: "none" });
      await invited(other, "standard", inviter);
      await service.auth.admin.updateUserById(inviter.id, { ban_duration: "1h" });
      forgetTheMinute();
      expect((await invite(admin, other, "admin")).error).toBeNull();
      expect(await pendingOf(other)).toMatchObject([{ app_role: "admin", is_usable: true }]);
    });

    it("are refused, with both actions, to everyone who is not an active App Admin", async () => {
      const former = await createAdmin("former-admin");
      await setProfile(service, former.id, DEACTIVATED);
      const visitor = { ...outsider, client: visitorClient() };
      const email = newAddress();
      const { id } = await invited(email);
      forgetTheMinute();
      for (const caller of [outsider, former, visitor]) {
        expect((await list(caller)).error?.code).toBe(DENIED);
        expect((await sendAgain(caller, email)).error?.code).toBe(DENIED);
        expect((await withdraw(caller, id)).error?.code).toBe(DENIED);
      }
      expect(await pendingOf(email)).toMatchObject([{ id }]);
    });
  });

  describe("sending again", () => {
    it("gives a new link with the role chosen now, and closes the earlier one", async () => {
      const email = newAddress();
      const first = await invited(email, "standard");
      forgetTheMinute();
      const { data: second, error } = await sendAgain(
        otherAdmin,
        ` ${email.toUpperCase()} `,
        "admin",
      );
      expect(error).toBeNull();
      expect(await pendingOf(email)).toMatchObject([{ id: second.id, app_role: "admin" }]);
      expect(await auditOf(second.id)).toEqual([
        {
          user_id: otherAdmin.id,
          action: "app_invitation.created",
          after_data: { app_role: "admin" },
        },
      ]);

      const guest = await createPerson("guest", email);
      expect((await read(guest, first.code)).error?.code).toBe(CLOSED);
      expect((await answer(guest, second.code)).error).toBeNull();
      expect(await roleOf(guest)).toBe("admin");
    });

    it("also replaces one that no longer works", async () => {
      const email = newAddress();
      const { id } = await invited(email);
      runSqlLocally(`update public.app_invitations set expires_at = now() where id = '${id}'`);
      forgetTheMinute();
      expect((await sendAgain(admin, email)).error).toBeNull();
      expect(await pendingOf(email)).toMatchObject([{ is_usable: true }]);
    });

    it("has the same limits, and a refusal keeps the earlier link", async () => {
      const email = newAddress();
      const { id } = await invited(email);
      const tooSoon = await sendAgain(admin, email);
      expect(tooSoon.error?.code).toBe(ADDRESS_LIMIT);
      expect(Number(tooSoon.error?.details)).toBeGreaterThan(0);
      forgetTheMinute();
      pretendSent(strangers(499), "1 hour");
      expect((await sendAgain(admin, email)).error?.code).toBe(APP_LIMIT);
      expect(await pendingOf(email)).toMatchObject([{ id }]);
    });

    it("refuses a role that does not exist, and the earlier link keeps working", async () => {
      const email = newAddress();
      const { id } = await invited(email);
      forgetTheMinute();
      expect((await sendAgain(admin, email, "owner")).error?.code).toBe("22023");
      expect(await pendingOf(email)).toMatchObject([{ id, app_role: "standard", is_usable: true }]);
    });

    it("is refused for an address that got an account, and for one with nothing pending", async () => {
      const { email } = await guestWith("standard");
      forgetTheMinute();
      expect((await sendAgain(admin, email)).error?.code).toBe(HAS_ACCOUNT);
      expect((await sendAgain(admin, newAddress())).error?.code).toBe(NOT_PENDING);
      const withdrawn = newAddress();
      await withdraw(admin, (await invited(withdrawn)).id);
      forgetTheMinute();
      expect((await sendAgain(admin, withdrawn)).error?.code).toBe(NOT_PENDING);
    });
  });

  describe("withdrawing", () => {
    it("closes the link for good, with one Audit Log row without the address", async () => {
      const { guest, id, code, email } = await guestWith("admin");
      expect((await withdraw(otherAdmin, id)).error).toBeNull();
      expect((await answer(guest, code)).error?.code).toBe(CLOSED);
      expect((await withdraw(admin, id)).error?.code).toBe(NOT_PENDING);
      expect((await withdraw(admin, randomUUID())).error?.code).toBe(NOT_PENDING);
      const { data: rows } = await service.from("audit_logs").select("*").eq("entity_id", id);
      const withdrawals = rows!.filter(({ action }) => action === "app_invitation.withdrawn");
      expect(withdrawals).toMatchObject([
        { user_id: otherAdmin.id, before_data: { app_role: "admin" }, after_data: null },
      ]);
      expect(JSON.stringify(rows)).not.toContain(email);
    });

    it("is refused after an acceptance, which keeps the role", async () => {
      const { guest, id, code } = await guestWith("admin");
      await answer(guest, code);
      expect((await withdraw(admin, id)).error?.code).toBe(NOT_PENDING);
      expect(await roleOf(guest)).toBe("admin");
    });
  });

  it("are forgotten 90 days after they were answered, withdrawn or expired", async () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    const invitations = {
      "recent-expiry": { expires_at: daysAgo(89) },
      "recent-answer": { expires_at: daysAgo(95), accepted_at: daysAgo(89) },
      "recent-withdrawal": { expires_at: daysAgo(95), revoked_at: daysAgo(89) },
      "old-expiry": { expires_at: daysAgo(91) },
      "old-answer": { expires_at: daysAgo(91), accepted_at: daysAgo(91) },
      "old-withdrawal": { expires_at: daysAgo(80), revoked_at: daysAgo(91) },
    };
    for (const [name, dates] of Object.entries(invitations)) {
      const { error } = await service.from("app_invitations").insert({
        ...dates,
        email: `${name}@example.test`,
        app_role: "standard",
        code_hash: `\\x${randomUUID().replaceAll("-", "")}`,
      });
      expect(error).toBeNull();
    }

    expect((await admin.client.rpc("purge_app_invitations")).error?.code).toBe(DENIED);
    expect((await service.rpc("purge_app_invitations")).data).toBe(3);
    const { data } = await service.from("app_invitations").select("email").order("email");
    expect(data?.map(({ email }) => email)).toEqual([
      "recent-answer@example.test",
      "recent-expiry@example.test",
      "recent-withdrawal@example.test",
    ]);
  });

  describe("two connections at once", () => {
    const afterItsLocks = <Result>(act: () => PromiseLike<Result>) =>
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(act);

    it("has one winner and one row of each kind when the same person accepts twice", async () => {
      const { guest, id, code } = await guestWith("admin");
      const answers = await Promise.all([answer(guest, code), answer(guest, code)]);
      expect(answers.map(({ error }) => error?.code).sort()).toEqual([CLOSED, undefined]);
      expect((await auditOf(id)).map(({ action }) => action)).toEqual([
        "app_invitation.created",
        "app_invitation.accepted",
        "user.role_changed",
      ]);
    });

    it("checks again after waiting for whoever withdrew the invitation", async () => {
      const { guest, id, code } = await guestWith("admin");
      const [accepted] = await Promise.all([
        afterItsLocks(() => answer(guest, code)),
        commitOnceSomeoneWaits(
          `update public.app_invitations set revoked_at = now() where id = '${id}'`,
        ),
      ]);
      expect(accepted.error?.code).toBe(CLOSED);
      expect(await roleOf(guest)).toBe("standard");
    });

    it("checks the inviter and the account again after waiting for the Profile", async () => {
      const inviter = await createAdmin("inviter");
      const { guest, code } = await guestWith("admin", inviter);
      const lockGuest = `select 1 from public.profiles where id = '${guest.id}' for update`;
      const [demoted] = await Promise.all([
        afterItsLocks(() => answer(guest, code)),
        commitOnceSomeoneWaits(
          `${lockGuest}; set local app.bypass_columns = 'app_role';
           update public.profiles set app_role = 'standard' where id = '${inviter.id}'`,
        ),
      ]);
      expect(demoted.error?.code).toBe(CLOSED);

      await setProfile(service, inviter.id, { app_role: "admin" });
      const [deactivated] = await Promise.all([
        afterItsLocks(() => answer(guest, code)),
        commitOnceSomeoneWaits(
          `${lockGuest}; set local app.bypass_columns = 'is_active,deactivated_at';
           update public.profiles set is_active = false, deactivated_at = now() where id = '${guest.id}'`,
        ),
      ]);
      expect(deactivated.error?.code).toBe(SIGNED_OUT);
      expect(await roleOf(guest)).toBe("standard");
    });

    it("does not deadlock with the demotion of the inviter, which locks every App Admin", async () => {
      const inviter = await createAdmin("inviter");
      const { guest, code } = await guestWith("standard", inviter);
      await setProfile(service, guest.id, { app_role: "admin" });
      const demotion = commitOnceSomeoneWaits(
        `set local lock_timeout = '3s';
         select 1 from public.profiles where id = '${guest.id}' for update`,
        `select public.is_last_active_admin('${inviter.id}');
         set local app.bypass_columns = 'app_role';
         update public.profiles set app_role = 'standard' where id = '${inviter.id}'`,
      );
      const [accepted] = await Promise.all([afterItsLocks(() => answer(guest, code)), demotion]);
      expect(accepted.error?.code).toBe(CLOSED);
      expect(await roleOf(guest)).toBe("admin");
    });

    const acceptance = ({ guest, id }: { guest: TestPerson; id: string }) => `
      select 1 from public.app_invitations where id = '${id}' for update;
      select 1 from public.profiles where id = '${guest.id}' for update;
      update public.app_invitations set accepted_at = now() where id = '${id}'`;

    it.each([
      ["withdrawing", NOT_PENDING, ({ id }: { id: string }) => withdraw(admin, id)],
      ["sending again", HAS_ACCOUNT, ({ email }: { email: string }) => sendAgain(admin, email)],
    ])(
      "refuses %s after waiting for an acceptance, and leaves no row",
      async (_what, code, act) => {
        const invitation = await guestWith("standard");
        forgetTheMinute();
        const [refused] = await Promise.all([
          afterItsLocks(() => act(invitation)),
          commitOnceSomeoneWaits(acceptance(invitation)),
        ]);
        expect(refused.error?.code).toBe(code);
        expect((await auditOf(invitation.id)).map(({ action }) => action)).toEqual([
          "app_invitation.created",
        ]);
        expect(await pendingOf(invitation.email)).toEqual([]);
      },
    );

    it("does not send again after waiting for whoever withdrew the invitation", async () => {
      const email = newAddress();
      const { id } = await invited(email);
      forgetTheMinute();
      const [refused] = await Promise.all([
        afterItsLocks(() => sendAgain(admin, email)),
        commitOnceSomeoneWaits(
          `update public.app_invitations set revoked_at = now() where id = '${id}'`,
        ),
      ]);
      expect(refused.error?.code).toBe(NOT_PENDING);
      expect(await pendingOf(email)).toEqual([]);
    });

    it.each([
      ["send", (caller: TestPerson) => invite(caller, newAddress())],
      ["send again", (caller: TestPerson, pending: string) => sendAgain(caller, pending)],
    ])(
      "does not %s for an App Admin who was demoted while they waited their turn",
      async (_what, act) => {
        const demoted = await createAdmin("demoted-admin");
        const pending = newAddress();
        await invited(pending);
        forgetTheMinute();
        const before = await allRows();
        const [refused] = await Promise.all([
          afterItsLocks(() => act(demoted, pending)),
          commitOnceSomeoneWaits(
            `select pg_advisory_xact_lock(hashtextextended('app_invitations', 0));
             set local app.bypass_columns = 'app_role';
             update public.profiles set app_role = 'standard' where id = '${demoted.id}'`,
          ),
        ]);
        expect(refused.error?.code).toBe(DENIED);
        expect(await allRows()).toEqual(before);
      },
    );

    it("does not withdraw for an App Admin who was demoted during the wait", async () => {
      const demoted = await createAdmin("demoted-admin");
      const email = newAddress();
      const { id } = await invited(email);
      const [refused] = await Promise.all([
        afterItsLocks(() => withdraw(demoted, id)),
        commitOnceSomeoneWaits(
          `select 1 from public.app_invitations where id = '${id}' for update;
           set local app.bypass_columns = 'app_role';
           update public.profiles set app_role = 'standard' where id = '${demoted.id}'`,
        ),
      ]);
      expect(refused.error?.code).toBe(DENIED);
      expect(await pendingOf(email)).toMatchObject([{ id }]);
    });

    it("leaves one pending when two App Admins send again", async () => {
      const email = newAddress();
      await invited(email);
      forgetTheMinute();
      const both = await Promise.all([sendAgain(admin, email), sendAgain(otherAdmin, email)]);
      expect(both.map(({ error }) => error?.code).sort()).toEqual([ADDRESS_LIMIT, undefined]);
      const sent = both.find(({ error }) => !error)!.data;
      expect(await pendingOf(email)).toMatchObject([{ id: sent.id }]);
    });

    it("ends an acceptance and a withdrawal with one winner, never a deadlock", async () => {
      for (let round = 0; round < 5; round++) {
        const { guest, id, code } = await guestWith("admin");
        const [accepted, withdrawn] = await Promise.all([answer(guest, code), withdraw(admin, id)]);
        expect([
          [undefined, NOT_PENDING],
          [CLOSED, undefined],
        ]).toContainEqual([accepted.error?.code, withdrawn.error?.code]);
        const actions = (await auditOf(id)).map(({ action }) => action);
        expect(actions.includes("app_invitation.withdrawn")).toBe(!withdrawn.error);
        expect(actions.includes("app_invitation.accepted")).toBe(!accepted.error);
        expect(await roleOf(guest)).toBe(accepted.error ? "standard" : "admin");
      }
    });
  });
});
