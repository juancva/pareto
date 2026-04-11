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
import * as Crypto from "expo-crypto";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { createClient } from "@blueprint/db";

import { useAuth } from "@/lib/auth-context";
import { reportError } from "@/lib/observability";

const supabase = createClient();

// ---------------------------------------------------------------------------
// Device ID (persistent, install-scoped UUID)
// ---------------------------------------------------------------------------

// Device.modelId is the iPhone hardware model (e.g. "iPhone15,2"), which is
// identical across millions of devices: useless for uniquely identifying a
// push-token holder. We persist a UUID in secure storage instead so the
// same device/install consistently presents one id to the backend.
const DEVICE_ID_KEY = "blueprint.push.device_id";

async function getOrCreateDeviceId(): Promise<string | null> {
  try {
    const existing = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (existing) return existing;
    const fresh = Crypto.randomUUID();
    await SecureStore.setItemAsync(DEVICE_ID_KEY, fresh);
    return fresh;
  } catch (err) {
    reportError(err, { scope: "push:register", step: "getOrCreateDeviceId" });
    return null;
  }
}

// ---------------------------------------------------------------------------
// Token registration
// ---------------------------------------------------------------------------

export type RegistrationOutcome =
  | { kind: "ok"; token: string }
  | { kind: "denied" }
  | { kind: "unsupported" }
  | { kind: "error" };

export async function registerForPushNotificationsAsync(): Promise<RegistrationOutcome> {
  // Push tokens are not available in simulators (except Android emulator with FCM)
  if (!Device.isDevice && Platform.OS === "ios") {
    console.warn("[push:register] Push notifications require a physical device on iOS.");
    return { kind: "unsupported" };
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

  // Request permission if not already granted. Wrap both calls because
  // Notifications.* can throw on OS edge cases (e.g. Android policy changes,
  // locked device at boot) and we never want that to crash the auth layout.
  let finalStatus: Notifications.PermissionStatus;
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
  } catch (err) {
    reportError(err, { scope: "push:register", step: "permissions" });
    return { kind: "error" };
  }

  if (finalStatus !== "granted") {
    return { kind: "denied" };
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
    return { kind: "error" };
  }

  // Resolve a stable device id from secure storage (UUID, per-install).
  const deviceId = await getOrCreateDeviceId();

  // Register token server-side
  try {
    const { error } = await supabase.rpc("register_push_token", {
      p_token: token,
      p_platform: Platform.OS,
      p_device_id: deviceId ?? undefined,
    });
    if (error) {
      reportError(error, { scope: "push:register", rpc: "register_push_token" });
      return { kind: "error" };
    }
  } catch (err) {
    reportError(err, { scope: "push:register", step: "rpc" });
    return { kind: "error" };
  }

  return { kind: "ok", token };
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
        .then((outcome) => {
          // Retry on transient errors only. Keep throttle on denied/unsupported
          // so we don't hammer permission prompts on every foreground (Sentry spam).
          if (outcome.kind === "error") lastRegistered.current = 0;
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
