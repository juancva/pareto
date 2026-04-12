/**
 * Native Supabase client for Blueprint (Expo).
 *
 * Uses expo-secure-store for encrypted token persistence on device.
 * Singleton pattern is safe on mobile (no Fluid Compute concerns).
 *
 * Env vars: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 * (validated by apps/mobile/src/lib/env.ts at app startup via side-effect import).
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import type { Database } from "@blueprint/types/database";

const ExpoSecureStoreAdapter = {
  async getItem(key: string) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      console.error(`[blueprint/db] SecureStore.getItem failed for key: ${key}`);
      return null;
    }
  },
  async setItem(key: string, value: string) {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      console.error(`[blueprint/db] SecureStore.setItem failed for key: ${key}`);
    }
  },
  async removeItem(key: string) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      console.error(`[blueprint/db] SecureStore.removeItem failed for key: ${key}`);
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
      "[blueprint/db] Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  }

  client = createSupabaseClient<Database>(url, key, {
    auth: {
      storage: ExpoSecureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false, // Deep linking handles OAuth callbacks
    },
  });

  return client;
}
