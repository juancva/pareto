/**
 * Shared Supabase client types for @pareto/db.
 *
 * Platform-specific client creation lives in:
 *   - client.web.ts (browser, uses @supabase/ssr createBrowserClient)
 *   - client.native.ts (Expo, uses expo-secure-store -- Phase 3)
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@pareto/types/database";

/** Typed Supabase client for Pareto apps. */
export type ParetoClient = SupabaseClient<Database>;
