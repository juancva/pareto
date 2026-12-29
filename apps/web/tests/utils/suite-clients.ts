import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { suiteAddress } from "./suite-address";

const newClient = (key: string | undefined): SupabaseClient =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export const serviceClient = () => newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
export const visitorClient = () => newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
