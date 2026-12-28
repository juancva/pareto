import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { suiteAddress } from "../../../utils/suite-address";

export const SUPABASE_URL = suiteAddress("SUPABASE_URL");

export function createAdminClient(): SupabaseClient {
  return createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
