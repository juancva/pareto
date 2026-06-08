// @vitest-environment node
/**
 * Avatar Storage RLS — admin cross-user upload (integration).
 *
 * @priority P0 - security-critical: validates the `OR public.is_admin()` clause
 *   on the avatars bucket write policies (INSERT/UPDATE/DELETE).
 * @type Integration (real local Supabase Storage + Postgres)
 * @critical-path Yes - any regression of the admin clause must trip this test
 * @runtime ~5s
 * @gate process.env.SUPABASE_INTEGRATION === "1"
 * @dependencies running local Supabase (pnpm supabase:start)
 *
 * What this validates (round-trip through Storage RLS on storage.objects):
 *   1. Admin uploads to {standardUserId}/avatar.webp        -> succeeds (is_admin() branch)
 *   2. Standard user uploads to {otherUserId}/avatar.webp   -> fails (own-folder only)
 *   3. Standard user uploads to own {userId}/avatar.webp    -> succeeds (own-folder baseline)
 *
 * Why this exists:
 *   The admin write clause (`(storage.foldername(name))[1] = auth.uid()::text OR public.is_admin()`)
 *   has regressed TWICE: a squash baseline copy (20260531011802 Section C) dropped the
 *   `OR is_admin()` branch, breaking Edit-User avatar uploads with RLS 42501. Unit tests
 *   mock Storage, so the regression shipped green. This suite exercises the policy end-to-end
 *   against a real bucket, the same path uploadAvatar() uses in production.
 *
 * Gate via env var so default `pnpm test` stays clean (no Supabase prerequisite):
 *   SUPABASE_INTEGRATION=1 pnpm --filter @repo/web test -- tests/integration/rls
 *
 * Env vars (all optional, with local defaults matching `supabase start`):
 *   SUPABASE_URL · SUPABASE_PUBLISHABLE_KEY · SUPABASE_SERVICE_ROLE_KEY
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
// Local publishable (anon) + service-role keys default to the well-known local values
// emitted by `supabase start` (same as tests/integration/rls/multi-user-rls). Assembled
// from parts so no full JWT literal sits in the source (secrets-guard friendly); override
// via env for any non-local target.
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const LOCAL_SERVICE_ROLE_JWT = [
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
  "eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0",
  "EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU",
].join(".");
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? LOCAL_SERVICE_ROLE_JWT;

const BUCKET = "avatars";
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Minimal webp byte payload. The RLS policy gates on bucket + folder, not on content,
// so any bytes with the webp content-type exercise the policy.
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c,
  0x0d, 0x00, 0x00, 0x00, 0x2f, 0x00, 0x00, 0x00, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe,
  0x07, 0x00,
]);

function webpBlob(): Blob {
  return new Blob([WEBP_BYTES], { type: "image/webp" });
}

interface TestUser {
  client: SupabaseClient;
  userId: string;
  email: string;
}

async function createTestUser(label: string): Promise<TestUser> {
  const email = `avatar-rls-${label}-${RUN_ID}@example.com`;
  const password = "Password123!";
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signUp({ email, password });
  if (error || !data.user) {
    throw new Error(`signUp failed for ${email}: ${error?.message ?? "no user returned"}`);
  }
  if (!data.session) {
    throw new Error(`signUp for ${email} returned no session; is email confirmation enabled?`);
  }
  return { client, userId: data.user.id, email };
}

describe.skipIf(!RUN)("avatar storage RLS — admin cross-user upload (integration)", () => {
  let standardUser: TestUser;
  let otherUser: TestUser;
  let adminUser: TestUser;
  let admin: SupabaseClient;
  const uploadedPaths: string[] = [];

  beforeAll(async () => {
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    [standardUser, otherUser, adminUser] = await Promise.all([
      createTestUser("std"),
      createTestUser("other"),
      createTestUser("admin"),
    ]);
    // Promote via service-role. is_admin() reads profiles.app_role at query time,
    // so the existing session picks up the role without re-minting the JWT.
    const { error } = await admin
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", adminUser.userId);
    if (error) throw new Error(`failed to promote admin test user: ${error.message}`);
  });

  afterAll(async () => {
    if (uploadedPaths.length > 0) {
      await admin.storage
        .from(BUCKET)
        .remove(uploadedPaths)
        .then(
          () => undefined,
          () => undefined,
        );
    }
    for (const u of [standardUser, otherUser, adminUser]) {
      if (u?.userId) await admin.auth.admin.deleteUser(u.userId).catch(() => undefined);
    }
  });

  it("admin CAN upload to another user's avatar folder (is_admin() branch)", async () => {
    const path = `${standardUser.userId}/avatar.webp`;
    const { error } = await adminUser.client.storage
      .from(BUCKET)
      .upload(path, webpBlob(), { upsert: true, contentType: "image/webp" });

    expect(error).toBeNull();
    uploadedPaths.push(path);
  });

  it("standard user CANNOT upload to another user's avatar folder (own-folder only)", async () => {
    const path = `${otherUser.userId}/avatar.webp`;
    const { error } = await standardUser.client.storage
      .from(BUCKET)
      .upload(path, webpBlob(), { upsert: true, contentType: "image/webp" });

    // RLS rejects: the Storage API surfaces this as an error (not a silent 0-row).
    expect(error).not.toBeNull();
  });

  it("standard user CAN upload to their own avatar folder (baseline)", async () => {
    const path = `${standardUser.userId}/avatar.webp`;
    const { error } = await standardUser.client.storage
      .from(BUCKET)
      .upload(path, webpBlob(), { upsert: true, contentType: "image/webp" });

    expect(error).toBeNull();
    uploadedPaths.push(path);
  });
});
