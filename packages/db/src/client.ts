/**
 * Shared Supabase client types for @blueprint/db.
 *
 * Platform-specific client creation lives in:
 *   - client.web.ts (browser, uses @supabase/ssr createBrowserClient)
 *   - client.native.ts (Expo, uses expo-secure-store -- Phase 3)
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@blueprint/types/database";

/** Typed Supabase client for Blueprint apps. */
export type BlueprintClient = SupabaseClient<Database>;
