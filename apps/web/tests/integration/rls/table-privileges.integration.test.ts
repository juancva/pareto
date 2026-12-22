import { expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const READABLE_SIGNED_OUT = ["app_settings", "legal_pages"];

it.skipIf(!RUN)(
  "browser roles only read tables; functions do the writing (integration)",
  async () => {
    const service = createClient(
      process.env.SUPABASE_URL ?? "http://127.0.0.1:54321",
      process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await service.rpc("get_client_table_privileges");
    expect(error).toBeNull();
    const rows = data as { table_name: string; grantee: string; privilege: string }[];

    expect(rows.filter(({ privilege }) => privilege !== "SELECT")).toEqual([]);
    const signedOut = rows.filter(({ grantee }) => grantee !== "authenticated");
    expect(signedOut.map(({ table_name }) => table_name).sort()).toEqual(READABLE_SIGNED_OUT);
  },
);
