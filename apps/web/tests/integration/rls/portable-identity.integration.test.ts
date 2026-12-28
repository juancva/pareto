// @vitest-environment node

import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";

import { ownOrganizationId, setMembership } from "@/tests/utils/memberships";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "@/tests/utils/suite-address";

const run = requireSuiteEnv("SUPABASE_INTEGRATION");
const password = "Password123!";
const supabaseUrl = suiteAddress("SUPABASE_URL");
const publishable = process.env.SUPABASE_PUBLISHABLE_KEY ?? "unset";
const issuer = "SELECT issuer FROM identity_private.issuers WHERE key = 'supabase'";
const client = (key: string) =>
  createClient(supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const withToken = (accessToken: string) =>
  createClient(supabaseUrl, publishable, { accessToken: async () => accessToken });

type ClaimPatch = Record<string, string | string[] | number | boolean | undefined>;

async function joinProfile(acting: ReturnType<typeof client>, actorId: string) {
  const channel = acting.channel(`user:${actorId}:profile`, { config: { private: true } });
  try {
    return await new Promise((resolve) => {
      channel.subscribe((status, error) => resolve({ status, message: error?.message }), 15_000);
    });
  } finally {
    await acting.removeChannel(channel);
  }
}

function localToken(token: string, patch: ClaimPatch): string {
  const key = runSqlLocally("SELECT current_setting('app.settings.jwt_secret', true)");
  if (!key) throw new Error("The local Supabase test signing key is missing");
  const claims = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString("utf8"));
  const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const message = `${encoded({ alg: "HS256", typ: "JWT" })}.${encoded({ ...claims, ...patch })}`;
  return `${message}.${createHmac("sha256", key).update(message).digest("base64url")}`;
}

it.skipIf(!run)(
  "retires the signed login while keeping the actor, membership, and avatar",
  async () => {
    const service = client(process.env.SUPABASE_SERVICE_ROLE_KEY ?? "unset");
    const first = client(publishable);
    const later = client(publishable);
    const remainingOwner = client(publishable);
    const email = `portable-${randomUUID()}@example.test`;
    const { data, error } = await first.auth.signUp({ email, password });
    expect(error).toBeNull();
    const userId = data.user!.id;
    const token = data.session!.access_token;
    const retired = createClient(supabaseUrl, publishable, {
      accessToken: async () => token,
    });
    const orgId = await ownOrganizationId(first);
    const peer = await remainingOwner.auth.signUp({
      email: `remaining-owner-${randomUUID()}@example.test`,
      password,
    });
    expect(peer.error).toBeNull();
    const peerId = peer.data.user!.id;
    const path = `${userId}/${randomUUID()}.webp`;
    let laterId: string | undefined;

    try {
      await setMembership(service, orgId, peerId, "owner");
      expect((await first.rpc("get_my_actor_id")).data).toBe(userId);
      expect(
        (
          await first.storage.from("avatars").upload(
            path,
            new Blob(["avatar"], {
              type: "image/webp",
            }),
          )
        ).error,
      ).toBeNull();

      expect((await service.auth.admin.deleteUser(userId)).error).toBeNull();
      expect((await retired.rpc("get_my_actor_id")).data).toBeNull();
      expect((await retired.from("organizations").select("id").eq("id", orgId)).data).toEqual([]);
      expect((await service.from("profiles").select("id").eq("id", userId).single()).data).toEqual({
        id: userId,
      });
      expect(
        (
          await service
            .from("organization_members")
            .select("user_id")
            .eq("organization_id", orgId)
            .eq("user_id", userId)
        ).data,
      ).toEqual([{ user_id: userId }]);
      expect((await service.storage.from("avatars").download(path)).error).toBeNull();

      const next = await later.auth.signUp({ email, password });
      expect(next.error).toBeNull();
      laterId = next.data.user?.id;
      expect(laterId).toBeTruthy();
      expect(laterId).not.toBe(userId);
      expect((await later.rpc("get_my_actor_id")).data).toBe(laterId);
      expect((await later.from("organizations").select("id").eq("id", orgId)).data).toEqual([]);
      expect(
        (
          await later.rpc("update_organization_name", {
            p_org_id: orgId,
            p_name: "Other account",
          })
        ).error,
      ).not.toBeNull();
      const invitation = await remainingOwner.rpc("invite_to_organization", {
        p_org_id: orgId,
        p_email: email,
        p_org_role: "member",
      });
      expect(invitation.error).toBeNull();
      expect((await later.from("organizations").select("id").eq("id", orgId)).data).toEqual([]);
      expect(
        (
          await remainingOwner.rpc("remove_organization_member", {
            p_org_id: orgId,
            p_user_id: userId,
          })
        ).error,
      ).toBeNull();
      expect(
        (await later.rpc("answer_my_invitation", { p_code: invitation.data.code, p_accept: true }))
          .error,
      ).toBeNull();
      expect((await later.from("organizations").select("id").eq("id", orgId)).data).toEqual([
        { id: orgId },
      ]);
    } finally {
      await service.storage.from("avatars").remove([path]);
      const ids = laterId ? [userId, laterId, peerId] : [userId, peerId];
      await service
        .from("organization_members")
        .update({ deleted_at: new Date().toISOString() })
        .in("user_id", ids);
      await service.from("profiles").delete().in("id", ids);
      for (const id of ids) await service.auth.admin.deleteUser(id);
    }
  },
);

it.skipIf(!run)(
  "moves a login atomically and retains access only through the approved subject",
  async () => {
    const service = client(process.env.SUPABASE_SERVICE_ROLE_KEY ?? "unset");
    const original = client(publishable);
    const replacement = client(publishable);
    const colleague = client(publishable);
    const suffix = randomUUID();
    const originalSignup = await original.auth.signUp({
      email: `old-${suffix}@example.test`,
      password,
    });
    const colleagueSignup = await colleague.auth.signUp({
      email: `peer-${suffix}@example.test`,
      password,
    });
    expect(originalSignup.error).toBeNull();
    expect(colleagueSignup.error).toBeNull();
    const actorId = originalSignup.data.user!.id;
    const colleagueId = colleagueSignup.data.user!.id;
    const shortId = () =>
      runSqlLocally(`SELECT public_id FROM public.profiles WHERE id = '${actorId}'`);
    const shortIdBefore = shortId();
    const nextSubject = randomUUID();
    const orgId = await ownOrganizationId(original);
    const path = `${actorId}/${randomUUID()}.webp`;
    const newPath = `${actorId}/${randomUUID()}.webp`;
    const foreignIssuer = `https://issuer-${suffix}.example.com`;
    const evidence = `verified-mapping-${suffix}`;
    const raceIssuer = `https://race-${suffix}.example.com`;
    const bind = (issuerSql: string, subject: string, target: string, proof: string) =>
      `SELECT identity_private.bind_verified_login((${issuerSql}), '${subject}', '${target}', '${proof}')`;
    const retire = `UPDATE identity_private.logins SET retired_at = now()
      WHERE issuer_key = 'supabase' AND subject = '${actorId}'`;
    const rename = (acting: ReturnType<typeof client>, name: string) =>
      acting.rpc("update_organization_name", { p_org_id: orgId, p_name: name });

    try {
      const avatar = original.storage.from("avatars");
      expect(
        (await avatar.upload(path, new Blob(["my avatar"], { type: "image/webp" }))).error,
      ).toBeNull();
      expect((await original.rpc("update_my_profile", { p_avatar_url: path })).error).toBeNull();
      expect((await original.rpc("get_my_actor_id")).data).toBe(actorId);
      const mismatched = localToken(originalSignup.data.session!.access_token, {
        sub: colleagueId,
      });
      expect((await colleague.rpc("get_my_actor_id")).data).toBe(colleagueId);
      const rejected = await withToken(mismatched).rpc("get_my_actor_id");
      expect(rejected.error).toBeNull();
      expect(rejected.data).toBeNull();
      expect(await joinProfile(original, actorId)).toMatchObject({ status: "SUBSCRIBED" });
      await setMembership(service, orgId, colleagueId, "owner");

      runSqlLocally(`INSERT INTO identity_private.issuers VALUES ('${suffix}', '${foreignIssuer}'), ('race-${suffix}', '${raceIssuer}');
      UPDATE storage.objects SET created_at = now() - interval '2 days'
      WHERE bucket_id = 'avatars' AND name = '${path}';`);
      const foreignBind = bind(
        `SELECT '${foreignIssuer}'`,
        actorId,
        colleagueId,
        `foreign-${evidence}`,
      );
      expect(runSqlLocally(foreignBind)).toBe(colleagueId);
      expect(runSqlLocally(foreignBind)).toBe(colleagueId);
      expect((await original.rpc("get_my_actor_id")).data).toBe(actorId);
      const signedForeign = localToken(originalSignup.data.session!.access_token, {
        iss: foreignIssuer,
      });
      const otherIssuer = withToken(signedForeign);
      expect((await otherIssuer.rpc("get_my_actor_id")).data).toBeNull();
      expect((await otherIssuer.from("organizations").select("id").eq("id", orgId)).data).toEqual(
        [],
      );
      expect((await rename(otherIssuer, "Wrong issuer")).error).not.toBeNull();

      const disputedSubject = randomUUID();
      const winning = bind(
        `SELECT '${raceIssuer}'`,
        disputedSubject,
        actorId,
        `winning-${evidence}`,
      );
      const losing = bind(
        `SELECT '${raceIssuer}'`,
        disputedSubject,
        colleagueId,
        `losing-${evidence}`,
      );
      const winner = commitOnceSomeoneWaits(winning);
      await vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 });
      expect(() => runSqlLocally(losing)).toThrow(/already associated/);
      await winner;
      expect(runSqlLocally(winning)).toBe(actorId);
      expect(() =>
        runSqlLocally(
          bind(`SELECT '${raceIssuer}'`, randomUUID(), colleagueId, `winning-${evidence}`),
        ),
      ).toThrow(/already associated/);

      const approved = bind(issuer, nextSubject, actorId, evidence);
      runSqlLocally(`BEGIN; ${retire}; ${approved}; ROLLBACK;`);
      expect((await original.rpc("get_my_actor_id")).data).toBe(actorId);
      expect((await rename(original, "Before handoff")).error).toBeNull();
      runSqlLocally(`BEGIN; ${retire}; ${approved}; COMMIT;`);
      expect(runSqlLocally(approved)).toBe(actorId);
      expect((await original.rpc("get_my_actor_id")).data).toBeNull();
      expect((await rename(original, "Retired actor")).error).not.toBeNull();
      expect(
        (
          await colleague.rpc("remove_organization_member", {
            p_user_id: colleagueId,
            p_org_id: orgId,
          })
        ).error?.code,
      ).toBe("ORG01");

      const failedProvisioning = await service.auth.admin.createUser({
        id: nextSubject,
        email: `peer-${suffix}@example.test`,
        email_confirm: true,
        password,
      });
      expect(failedProvisioning.error).not.toBeNull();
      expect((await original.rpc("get_my_actor_id")).data).toBeNull();
      expect(runSqlLocally(approved)).toBe(actorId);

      const email = `replacement-${suffix}@example.test`;
      const created = await service.auth.admin.createUser({
        id: nextSubject,
        email,
        email_confirm: false,
        password,
      });
      expect(created.error).toBeNull();
      expect(created.data.user?.id).toBe(nextSubject);
      expect(
        (
          await colleague.rpc("remove_organization_member", {
            p_user_id: colleagueId,
            p_org_id: orgId,
          })
        ).error?.code,
      ).toBe("ORG01");
      expect(
        (await service.auth.admin.updateUserById(nextSubject, { email_confirm: true })).error,
      ).toBeNull();
      expect((await replacement.auth.signInWithPassword({ email, password })).error).toBeNull();
      expect(
        (
          await service.rpc("close_supabase_login_sessions", {
            p_user_id: actorId,
            p_expected_subject: actorId,
          })
        ).error?.code,
      ).toBe("22023");
      expect((await service.rpc("close_user_sessions", { p_user_id: actorId })).error?.code).toBe(
        "22023",
      );
      expect((await replacement.auth.signInWithPassword({ email, password })).error).toBeNull();
      expect((await replacement.rpc("get_my_actor_id")).data).toBe(actorId);
      expect((await replacement.rpc("get_my_profile")).data).toMatchObject({
        id: actorId,
        avatar_url: path,
        email,
      });
      expect(shortIdBefore).toMatch(/^user_/);
      expect(shortId()).toBe(shortIdBefore);
      expect((await rename(replacement, "After handoff")).error).toBeNull();
      expect(
        (await replacement.storage.from("avatars").list(actorId)).data?.map(({ name }) => name),
      ).toEqual([path.split("/")[1]]);
      const image = new Blob(["new avatar"], { type: "image/webp" });
      expect((await avatar.upload(newPath, image)).error).toMatchObject({ statusCode: "403" });
      expect((await replacement.storage.from("avatars").upload(newPath, image)).error).toBeNull();
      expect(await joinProfile(original, actorId)).toMatchObject({
        status: "CHANNEL_ERROR",
        message: expect.stringMatching(/permission|unauthorized/i),
      });
      expect(await joinProfile(replacement, actorId)).toMatchObject({ status: "SUBSCRIBED" });

      expect((await service.auth.admin.deleteUser(actorId)).error).toBeNull();
      expect(
        runSqlLocally(
          `SELECT count(*) FROM public.get_leftover_uploads() WHERE storage_path = '${path}'`,
        ),
      ).toBe("0");
      expect(() => runSqlLocally(bind(issuer, actorId, actorId, `retry-old-${evidence}`))).toThrow(
        /already associated/,
      );
      expect((await rename(replacement, "Old login deleted")).error).toBeNull();

      expect(
        (
          await replacement.rpc("update_member_role", {
            p_user_id: colleagueId,
            p_new_role: "member",
            p_org_id: orgId,
          })
        ).error,
      ).toBeNull();
      expect((await rename(colleague, "Stale owner token")).error).not.toBeNull();
      expect(
        (
          await replacement.rpc("remove_organization_member", {
            p_user_id: colleagueId,
            p_org_id: orgId,
          })
        ).error,
      ).toBeNull();
      expect((await colleague.from("organizations").select("id").eq("id", orgId)).data).toEqual([]);
      const removal = await service
        .from("audit_logs")
        .select("user_id")
        .eq("action", "organization.member_removed")
        .eq("entity_id", colleagueId)
        .single();
      expect(removal.data).toEqual({ user_id: actorId });
    } finally {
      await service.storage.from("avatars").remove([path, newPath]);
      await service
        .from("organization_members")
        .update({ deleted_at: new Date().toISOString() })
        .in("user_id", [actorId, colleagueId])
        .is("deleted_at", null);
      await service.from("profiles").delete().in("id", [actorId, colleagueId]);
      for (const subject of [actorId, nextSubject, colleagueId])
        await service.auth.admin.deleteUser(subject);
    }
  },
);

it.skipIf(!run)(
  "rejects signed tokens outside the issuer, audience and session context",
  async () => {
    const auth = client(publishable);
    const service = client(process.env.SUPABASE_SERVICE_ROLE_KEY ?? "unset");
    const email = `token-context-${randomUUID()}@example.test`;
    const { data, error } = await auth.auth.signUp({ email, password });
    expect(error).toBeNull();
    const userId = data.user!.id;
    const original = data.session!.access_token;
    const oauthClientId = randomUUID();

    try {
      const signed = (patch: ClaimPatch) => localToken(original, patch);
      const resolve = (accessToken: string) => withToken(accessToken).rpc("get_my_actor_id");

      expect((await resolve(signed({}))).data).toBe(userId);
      expect((await resolve(signed({ aud: "authenticated" }))).data).toBe(userId);
      expect((await resolve(signed({ aud: ["authenticated"] }))).data).toBe(userId);
      for (const patch of [
        { iss: "https://unregistered.example.com/auth/v1" },
        { aud: "another-client" },
        { aud: ["authenticated", "another-client"] },
        { exp: Math.floor(Date.now() / 1_000) - 120 },
        { session_id: randomUUID() },
        { sub: randomUUID() },
        { is_anonymous: true },
      ]) {
        const response = await resolve(signed(patch));
        expect(response.data).toBeNull();
        expect([200, 401]).toContain(response.status);
      }

      runSqlLocally(`INSERT INTO auth.oauth_clients
        (id, registration_type, redirect_uris, grant_types, token_endpoint_auth_method)
        VALUES ('${oauthClientId}', 'manual', 'https://example.com', 'authorization_code', 'none')`);
      for (const [table, column, value] of [
        ["users", "banned_until", "now() + interval '1 hour'"],
        ["sessions", "not_after", "now() - interval '1 hour'"],
        ["sessions", "oauth_client_id", `'${oauthClientId}'`],
      ] as const) {
        const set = (expression: string) =>
          runSqlLocally(`UPDATE auth.${table} SET ${column} = ${expression}
            WHERE ${table === "users" ? "id" : "user_id"} = '${userId}'`);
        expect(set(value)).toBe("UPDATE 1");
        expect(await resolve(original), column).toMatchObject({ data: null, error: null });
        set("NULL");
        expect((await resolve(original)).data).toBe(userId);
      }

      expect(
        (
          await service
            .from("profiles")
            .update({ deleted_at: new Date().toISOString() })
            .eq("id", userId)
        ).error,
      ).toBeNull();
      expect(
        (await service.from("profiles").update({ deleted_at: null }).eq("id", userId)).error,
      ).toBeNull();
      expect((await resolve(original)).data).toBeNull();
    } finally {
      runSqlLocally(`DELETE FROM auth.oauth_clients WHERE id = '${oauthClientId}'`);
      await service.from("profiles").delete().eq("id", userId);
      await service.auth.admin.deleteUser(userId);
    }
  },
);
