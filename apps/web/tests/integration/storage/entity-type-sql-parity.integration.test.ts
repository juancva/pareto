// @vitest-environment node

import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { ALLOWED_ENTITY_TYPES } from "@repo/storage";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const LOCAL_SERVICE_ROLE_JWT = [
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
  "eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0",
  "EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU",
].join(".");
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? LOCAL_SERVICE_ROLE_JWT;

describe.skipIf(!RUN)("is_valid_entity_type SQL parity (integration)", () => {
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  it.each([...ALLOWED_ENTITY_TYPES])("accepts TS-allowed entity type %s", async (entityType) => {
    const { data, error } = await admin.rpc("is_valid_entity_type", { p_value: entityType });
    expect(error).toBeNull();
    expect(data).toBe(true);
  });

  it("rejects a value outside the allowlist", async () => {
    const { data, error } = await admin.rpc("is_valid_entity_type", { p_value: "not-a-type" });
    expect(error).toBeNull();
    expect(data).toBe(false);
  });

  it("returns NULL for NULL input (documented in the function COMMENT)", async () => {
    const { data, error } = await admin.rpc("is_valid_entity_type", {
      p_value: null as unknown as string,
    });
    expect(error).toBeNull();
    expect(data).toBeNull();
  });
});
