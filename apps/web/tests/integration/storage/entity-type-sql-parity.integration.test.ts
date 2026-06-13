// @vitest-environment node
/**
 * SQL is_valid_entity_type vs TS ALLOWED_ENTITY_TYPES parity (integration).
 *
 * @priority P1 - security-relevant: the SQL function is the last line of
 *   defense behind the TS/Deno allowlists (ADR-0080). The unit half
 *   (packages/storage/src/_internal/storage-constants-parity.test.ts) locks
 *   the three importable copies together; this suite locks the SQL copy to
 *   them by executing the function against a real local Postgres.
 * @type Integration (real local Supabase Postgres)
 * @critical-path No - parity guard, not a user flow
 * @runtime ~2s
 * @gate process.env.SUPABASE_INTEGRATION === "1" (ADR-0125)
 * @dependencies running local Supabase (pnpm supabase:start)
 *
 * What this validates:
 *   1. Every TS-allowed entity type -> is_valid_entity_type(value) = true
 *   2. A value outside the allowlist  -> false
 *   3. NULL in -> NULL out (documented in the function's COMMENT; callers
 *      must handle NULL semantics explicitly)
 *
 * The TS side is read from apps/web's own copy (@/lib/storage/constants);
 * the unit parity test guarantees that copy matches packages/storage and the
 * Deno _shared file, so a green here means all four copies agree.
 *
 * Client: service_role. EXECUTE on is_valid_entity_type was revoked from
 * anon/authenticated (20260531032538_anon_grant_least_privilege.sql, D1b);
 * at runtime it is only called inside SECURITY DEFINER functions.
 *
 * Run: SUPABASE_INTEGRATION=1 pnpm --filter @repo/web test -- tests/integration/storage
 */

import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { ALLOWED_ENTITY_TYPES } from "@/lib/storage/constants";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
// Well-known local service-role JWT emitted by `supabase start`, assembled from
// parts so no full JWT literal sits in the source (secrets-guard friendly);
// override via env for any non-local target. Same pattern as tests/integration/rls/.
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
