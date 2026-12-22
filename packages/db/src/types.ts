/**
 * Shared Supabase client types for @repo/db.
 *
 * The browser client lives in client.ts (@supabase/ssr createBrowserClient).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@repo/types/database";

/** Typed Supabase client for Pareto apps. */
export type ParetoClient = SupabaseClient<Database>;
