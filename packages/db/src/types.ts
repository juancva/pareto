import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@repo/types/database";

export type ParetoClient = SupabaseClient<Database>;
