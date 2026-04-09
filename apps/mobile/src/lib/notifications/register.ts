/**
 * Push notification registration.
 *
 * registerForPushNotificationsAsync: requests permission, obtains Expo push token,
 * registers it server-side via the register_push_token RPC.
 *
 * usePushRegistration: hook that calls registration on mount and when the app
 * returns to the foreground, so tokens stay fresh after reinstalls or OS resets.
 */
import "./handler"; // configure foreground handler at module load

import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { createClient } from "@blueprint/db";

import { useAuth } from "@/lib/auth-context";

// ---------------------------------------------------------------------------
// Token registration
// ---------------------------------------------------------------------------

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  // Push tokens are not available in simulators (except Android emulator with FCM)
  if (!Device.isDevice && Platform.OS === "ios") {
    console.error("[push:register] Push notifications require a physical device on iOS.");
    return null;
  }

  // Android channel (required for Android 8+)
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  // Request permission if not already granted
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.error("[push:register] Push notification permission not granted.");
    return null;
  }

  // Retrieve Expo push token
  let token: string;
  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });
    token = tokenResult.data;
  } catch (err) {
    console.error("[push:register] Failed to get Expo push token:", err);
    return null;
  }

  // Register token server-side
  try {
    const supabase = createClient();
    const { error } = await supabase.rpc("register_push_token", {
      p_token: token,
      p_platform: Platform.OS,
      p_device_id: Device.modelId ?? null,
    });
    if (error) {
      console.error("[push:register] RPC register_push_token failed:", error.message);
    }
  } catch (err) {
    console.error("[push:register] Unexpected error registering push token:", err);
  }

  return token;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

const THROTTLE_MS = 24 * 60 * 60 * 1000; // 24 hours

export function usePushRegistration(): void {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const lastRegistered = useRef<number>(0);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  useEffect(() => {
    if (!userId) return;

    const tryRegister = () => {
      if (!isMounted.current) return;
      const now = Date.now();
      if (now - lastRegistered.current < THROTTLE_MS) return;
      lastRegistered.current = now;
      registerForPushNotificationsAsync();
    };

    // Register on mount
    tryRegister();

    // Re-register when app returns to foreground (token may rotate)
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        tryRegister();
      }
    });

    return () => subscription.remove();
  }, [userId]);
}
