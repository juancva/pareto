import { createHmac, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";

import {
  workspaceIdsOf,
  ownWorkspaceId,
  publicIdOf,
  setMembership,
} from "@/tests/utils/memberships";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { giveName } from "@/tests/utils/test-person";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { changeMemberRole, renameWorkspace, updateMyProfile } from "@/tests/utils/versioned-edits";
import { suiteAddress } from "@/tests/utils/suite-address";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";

const run = requireSuiteEnv("SUPABASE_INTEGRATION");
const password = "Password123!";
const supabaseUrl = suiteAddress("SUPABASE_URL");
const publishable = process.env.SUPABASE_PUBLISHABLE_KEY ?? "unset";
const issuer = "SELECT issuer FROM private.issuers WHERE key = 'supabase'";
const withToken = (accessToken: string) =>
  createClient(supabaseUrl, publishable, { accessToken: async () => accessToken });

type ClaimPatch = Record<string, string | string[] | number | boolean | undefined>;

async function joinProfile(acting: SupabaseClient, actorId: string) {
  const channel = acting.channel(`user:${actorId}:profile`, { config: { private: true } });
  try {
    return await new Promise((resolve) => {
      channel.subscribe((status, error) => resolve({ status, message: error?.message }), 15_000);
    });
  } finally {
    await acting.removeChannel(channel);
  }
}

let signingKey: string | undefined;

function localToken(token: string, patch: ClaimPatch): string {
  signingKey ??= runSqlLocally("SELECT current_setting('app.settings.jwt_secret', true)");
  if (!signingKey) throw new Error("The local Supabase test signing key is missing");
  const claims = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString("utf8"));
  const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const message = `${encoded({ alg: "HS256", typ: "JWT" })}.${encoded({ ...claims, ...patch })}`;
  return `${message}.${createHmac("sha256", signingKey).update(message).digest("base64url")}`;
}

it.skipIf(!run)(
  "retires the signed login while keeping the actor, membership, and avatar",
  async () => {
    const service = serviceClient();
    const first = visitorClient();
    const later = visitorClient();
    const remainingOwner = visitorClient();
    const email = `portable-${randomUUID()}@example.test`;
    const { data, error } = await first.auth.signUp({ email, password });
    expect(error).toBeNull();
    const userId = data.user!.id;
    const token = data.session!.access_token;
    const retired = withToken(token);
    await giveName(service, userId);
    const workspaceId = await ownWorkspaceId(first);
    const peer = await remainingOwner.auth.signUp({
      email: `remaining-owner-${randomUUID()}@example.test`,
      password,
    });
    expect(peer.error).toBeNull();
    const peerId = peer.data.user!.id;
    const path = `${userId}/${randomUUID()}.webp`;
    let laterId: string | undefined;

    try {
      await setMembership(service, workspaceId, peerId, "owner");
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
      expect(await workspaceIdsOf(retired)).not.toContain(workspaceId);
      expect((await service.from("profiles").select("id").eq("id", userId).single()).data).toEqual({
        id: userId,
      });
      expect(
        (
          await service
            .from("workspace_members")
            .select("user_id")
            .eq("workspace_id", workspaceId)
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
      expect(await workspaceIdsOf(later)).not.toContain(workspaceId);
      expect(
        (await renameWorkspace(service, later, workspaceId, "Other account")).error,
      ).not.toBeNull();
      const invitation = await remainingOwner.rpc("invite_to_workspace", {
        p_workspace_id: workspaceId,
        p_email: email,
        p_workspace_role: "member",
      });
      expect(invitation.error).toBeNull();
      expect(await workspaceIdsOf(later)).not.toContain(workspaceId);
      expect(
        (
          await remainingOwner.rpc("remove_workspace_member", {
            p_workspace_id: workspaceId,
            p_user_id: userId,
          })
        ).error,
      ).toBeNull();
      expect(
        (await later.rpc("answer_my_invitation", { p_code: invitation.data.code, p_accept: true }))
          .error,
      ).toBeNull();
      expect(await workspaceIdsOf(later)).toContain(workspaceId);
    } finally {
      await service.storage.from("avatars").remove([path]);
      const ids = laterId ? [userId, laterId, peerId] : [userId, peerId];
      await service
        .from("workspace_members")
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
    const service = serviceClient();
    const original = visitorClient();
    const replacement = visitorClient();
    const colleague = visitorClient();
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
    const publicId = () =>
      runSqlLocally(`SELECT public_id FROM public.profiles WHERE id = '${actorId}'`);
    const publicIdBefore = publicId();
    const nextSubject = randomUUID();
    await giveName(service, actorId);
    const workspaceId = await ownWorkspaceId(original);
    const path = `${actorId}/${randomUUID()}.webp`;
    const newPath = `${actorId}/${randomUUID()}.webp`;
    const foreignIssuer = `https://issuer-${suffix}.example.com`;
    const evidence = `verified-mapping-${suffix}`;
    const raceIssuer = `https://race-${suffix}.example.com`;
    const bind = (issuerSql: string, subject: string, target: string, proof: string) =>
      `SELECT private.bind_verified_login((${issuerSql}), '${subject}', '${target}', '${proof}')`;
    const retire = `UPDATE private.logins SET retired_at = now()
      WHERE issuer_key = 'supabase' AND subject = '${actorId}'`;
    const rename = (acting: SupabaseClient, name: string) =>
      renameWorkspace(service, acting, workspaceId, name);

    try {
      const avatar = original.storage.from("avatars");
      expect(
        (await avatar.upload(path, new Blob(["my avatar"], { type: "image/webp" }))).error,
      ).toBeNull();
      expect((await updateMyProfile(original, { p_avatar_url: path })).error).toBeNull();
      expect((await original.rpc("get_my_actor_id")).data).toBe(actorId);
      const mismatched = localToken(originalSignup.data.session!.access_token, {
        sub: colleagueId,
      });
      expect((await colleague.rpc("get_my_actor_id")).data).toBe(colleagueId);
      const rejected = await withToken(mismatched).rpc("get_my_actor_id");
      expect(rejected.error).toBeNull();
      expect(rejected.data).toBeNull();
      expect(await joinProfile(original, actorId)).toMatchObject({ status: "SUBSCRIBED" });
      await setMembership(service, workspaceId, colleagueId, "owner");

      runSqlLocally(`INSERT INTO private.issuers VALUES ('${suffix}', '${foreignIssuer}'), ('race-${suffix}', '${raceIssuer}');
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
      expect(await workspaceIdsOf(otherIssuer)).not.toContain(workspaceId);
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
          await colleague.rpc("remove_workspace_member", {
            p_user_id: colleagueId,
            p_workspace_id: workspaceId,
          })
        ).error?.code,
      ).toBe("WSP01");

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
          await colleague.rpc("remove_workspace_member", {
            p_user_id: colleagueId,
            p_workspace_id: workspaceId,
          })
        ).error?.code,
      ).toBe("WSP01");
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
      expect((await replacement.auth.signInWithPassword({ email, password })).error).toBeNull();
      expect((await replacement.rpc("get_my_actor_id")).data).toBe(actorId);
      expect((await replacement.rpc("get_my_profile")).data).toMatchObject({
        id: actorId,
        avatar_url: path,
        email,
      });
      expect(publicIdBefore).toMatch(/^user_/);
      expect(publicId()).toBe(publicIdBefore);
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
          await changeMemberRole(service, replacement, {
            workspaceId: workspaceId,
            userId: colleagueId,
            newRole: "member",
          })
        ).error,
      ).toBeNull();
      expect((await rename(colleague, "Stale owner token")).error).not.toBeNull();
      expect(
        (
          await replacement.rpc("remove_workspace_member", {
            p_user_id: colleagueId,
            p_workspace_id: workspaceId,
          })
        ).error,
      ).toBeNull();
      expect(await workspaceIdsOf(colleague)).not.toContain(workspaceId);
      const removal = await service
        .from("audit_logs")
        .select("actor_id")
        .eq("action", "workspace.member_removed")
        .eq("entity_id", await publicIdOf(service, "profiles", colleagueId))
        .single();
      expect(removal.data).toEqual({ actor_id: actorId });
    } finally {
      await service.storage.from("avatars").remove([path, newPath]);
      await service
        .from("workspace_members")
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
    const auth = visitorClient();
    const service = serviceClient();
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

it.skipIf(!run)(
  "a row belongs to a profile, and only what leaves with one login to a login",
  () => {
    const LEAVES_WITH_ONE_LOGIN = ["private.password_tries"];
    const tables = runSqlLocally(`
    select distinct conrelid::regclass from pg_constraint
    join pg_class on pg_class.oid = conrelid
    join pg_namespace on pg_namespace.oid = relnamespace
    where contype = 'f' and confrelid = 'auth.users'::regclass
      and nspname not in ('auth', 'storage')
  `);
    expect(
      tables.split("\n"),
      "Reference profiles.id, not auth.users: a person can replace their login, and the row stays with the old one.",
    ).toEqual(LEAVES_WITH_ONE_LOGIN);
  },
);
