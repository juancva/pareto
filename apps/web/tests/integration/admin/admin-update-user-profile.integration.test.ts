import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const ADMIN_EMAIL = "admin@example.test";
const ADMIN_PASSWORD = "Password123!";
const TARGET_ID = "00000000-0000-0000-0000-000000000011";

describe.skipIf(!RUN)("admin_update_user_profile (integration)", () => {
  let adminClient: SupabaseClient;
  let service: SupabaseClient;
  let originalFirstName: string | null = null;
  let loadedVersion: string;
  const newFirstName = `RegressionEdit-${Date.now()}`;

  beforeAll(async () => {
    service = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    adminClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signInError } = await adminClient.auth.signInWithPassword({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    });
    if (signInError) {
      throw new Error(
        `admin sign-in failed: ${signInError.message}. ` +
          "Ensure local Supabase is running with the seeded admin (pnpm supabase:reset).",
      );
    }

    const { data } = await service
      .from("profiles")
      .select("first_name, updated_at")
      .eq("id", TARGET_ID)
      .maybeSingle();
    originalFirstName = data?.first_name ?? null;
    loadedVersion = data?.updated_at;
  });

  afterAll(async () => {
    await service
      .from("profiles")
      .update({ first_name: originalFirstName })
      .eq("id", TARGET_ID)
      .then(
        () => undefined,
        () => undefined,
      );
  });

  it("lets an authenticated admin edit a user and returns the updated row", async () => {
    const { data, error } = await adminClient.rpc("admin_update_user_profile", {
      p_user_id: TARGET_ID,
      p_first_name: newFirstName,
      p_expected_updated_at: loadedVersion,
    });

    expect(error).toBeNull();
    expect(data).toMatchObject({ id: TARGET_ID, first_name: newFirstName });

    const { data: persisted } = await service
      .from("profiles")
      .select("first_name")
      .eq("id", TARGET_ID)
      .maybeSingle();
    expect(persisted?.first_name).toBe(newFirstName);
  });

  it("records which field changed, and no copy of the name", async () => {
    const publicId = await publicIdOf(service, "profiles", TARGET_ID);
    const { data, error } = await service
      .from("audit_logs")
      .select("action, entity_type, entity_id, before_data, after_data")
      .eq("action", "user.profile_updated")
      .eq("entity_id", publicId)
      .order("created_at", { ascending: false })
      .limit(1);

    expect(error).toBeNull();
    expect(data?.length ?? 0).toBeGreaterThanOrEqual(1);
    expect(data?.[0]).toMatchObject({
      action: "user.profile_updated",
      entity_type: "user",
      entity_id: publicId,
    });
    expect(data?.[0]?.before_data).toBeNull();
    expect(data?.[0]?.after_data).toEqual({ changed_fields: ["first_name"] });
  });
});
