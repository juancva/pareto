/**
 * Native Supabase client for Pareto (Expo).
 *
 * Uses expo-secure-store for encrypted token persistence on device.
 * Singleton pattern is safe on mobile (no Fluid Compute concerns).
 *
 * Env vars: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 * (validated by apps/mobile/src/lib/env.ts at app startup via side-effect import).
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import type { Database } from "@pareto/types/database";
import { reportError } from "./errors";

const ExpoSecureStoreAdapter = {
  async getItem(key: string) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch (err) {
      reportError(err, { op: "SecureStore.getItem" });
      return null;
    }
  },
  async setItem(key: string, value: string) {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch (err) {
      reportError(err, { op: "SecureStore.setItem" });
    }
  },
  async removeItem(key: string) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch (err) {
      reportError(err, { op: "SecureStore.removeItem" });
    }
  },
};

let client: ReturnType<typeof createSupabaseClient<Database>> | null = null;

export function createClient() {
  if (client) return client;

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "[pareto/db] Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  }

  client = createSupabaseClient<Database>(url, key, {
    auth: {
      storage: ExpoSecureStoreAdapter,
      // PKCE flow is mandatory for OAuth on native (Apple/Google/GitHub).
      // supabase-js v2 defaults to "implicit" when unset on createClient
      // (PKCE default only applies to @supabase/ssr.createBrowserClient).
      // apps/mobile/src/lib/auth/oauth.ts depends on supabase-js owning the verifier.
      flowType: "pkce",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false, // Deep linking handles OAuth callbacks
    },
  });

  return client;
}
