// @vitest-environment node

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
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
  const email = `avatar-rls-${label}-${RUN_ID}@example.test`;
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
      await deleteTestUser(admin, u?.userId);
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
