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
import { reportError } from "@/lib/observability";

const supabase = createClient();

// ---------------------------------------------------------------------------
// Token registration
// ---------------------------------------------------------------------------

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  // Push tokens are not available in simulators (except Android emulator with FCM)
  if (!Device.isDevice && Platform.OS === "ios") {
    console.warn("[push:register] Push notifications require a physical device on iOS.");
    return null;
  }

  // Android channel (required for Android 8+)
  if (Platform.OS === "android") {
    try {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    } catch (err) {
      reportError(err, { scope: "push:register", step: "setNotificationChannelAsync" });
    }
  }

  // Request permission if not already granted
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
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
    reportError(err, { scope: "push:register", step: "getExpoPushTokenAsync" });
    return null;
  }

  // Register token server-side
  try {
    const { error } = await supabase.rpc("register_push_token", {
      p_token: token,
      p_platform: Platform.OS,
      p_device_id: Device.modelId ?? null,
    });
    if (error) {
      reportError(error, { scope: "push:register", rpc: "register_push_token" });
    }
  } catch (err) {
    reportError(err, { scope: "push:register", step: "rpc" });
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
  const lastUserId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!userId) {
      lastUserId.current = undefined;
      lastRegistered.current = 0;
      return;
    }

    // Reset throttle when the signed-in user changes so user B registers
    // even if user A registered within the 24h window on the same device.
    if (lastUserId.current !== userId) {
      lastUserId.current = userId;
      lastRegistered.current = 0;
    }

    const tryRegister = () => {
      const now = Date.now();
      if (now - lastRegistered.current < THROTTLE_MS) return;
      lastRegistered.current = now;
      registerForPushNotificationsAsync()
        .then((token) => {
          // If registration produced no token (permission denied, RPC failure,
          // simulator), clear the throttle so the next foreground attempt can retry.
          if (!token) lastRegistered.current = 0;
        })
        .catch((err) => {
          lastRegistered.current = 0;
          reportError(err, { scope: "push:register", step: "tryRegister" });
        });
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
