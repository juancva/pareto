import { expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

it.skipIf(!RUN)("every public table has row level security on (integration)", async () => {
  const service = createClient(
    process.env.SUPABASE_URL ?? "http://127.0.0.1:54321",
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await service.rpc("get_tables_without_rls");
  expect(error).toBeNull();
  expect(data).toEqual([]);
});
