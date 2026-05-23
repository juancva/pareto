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

import { createClient } from "@pareto/db";

import { useAuth } from "@/lib/auth-context";
import { reportError } from "@/lib/observability";

// ---------------------------------------------------------------------------
// Device ID (persistent, install-scoped UUID)
// ---------------------------------------------------------------------------

// Device.modelId is the iPhone hardware model (e.g. "iPhone15,2"), which is
// identical across millions of devices: useless for uniquely identifying a
// push-token holder. We persist a UUID in secure storage instead so the
// same device/install consistently presents one id to the backend.
const DEVICE_ID_KEY = "pareto.push.device_id";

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
  // Push tokens are not available in simulators
  if (!Device.isDevice) {
    // Expected in dev: do not pollute error dashboards with a non-error.
    if (__DEV__) {
      console.info(`[push:register] Skipped: ${Platform.OS} simulator`);
    }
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
  // SecureStore may fail on locked/corrupt keychains. We cannot send `undefined`
  // as p_device_id because Supabase JS drops undefined keys from the JSON
  // payload entirely, which would route the call to a different RPC overload
  // signature (or fail with "No function matches the given name and argument
  // types"). Fail fast instead so usePushRegistration retries on next foreground.
  const deviceId = await getOrCreateDeviceId();
  if (!deviceId) {
    return { kind: "error" };
  }

  // Register token server-side
  try {
    // Per-call client: picks up the current session state, avoiding stale
    // tokens from a previous user on shared-device sign-out/sign-in.
    const supabase = createClient();
    const { error } = await supabase.rpc("register_push_token", {
      p_token: token,
      p_platform: Platform.OS,
      p_device_id: deviceId,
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
// Cap consecutive error retries so a persistent failure (e.g. missing RPC,
// network down) does not hammer the server on every foreground resume.
// After hitting the cap, wait RETRY_COOLDOWN_MS before trying again so
// a device that recovers network connectivity can eventually re-register.
const MAX_ERROR_RETRIES = 3;
const RETRY_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes

export function usePushRegistration(): void {
  const { session } = useAuth();
  const userId = session?.user?.id;
  // S7-EC01: gate on session.access_token, not just userId. On iOS cold-start
  // with FaceID-locked keychain, RQ-persisted user data can rehydrate userId
  // BEFORE the supabase client has its JWT restored from SecureStore. The RPC
  // call would then hit RLS as unauthenticated and burn retry budget silently.
  const accessToken = session?.access_token;
  const lastRegistered = useRef<number>(0);
  const lastUserId = useRef<string | undefined>(undefined);
  const errorRetries = useRef<number>(0);
  const lastErrorTime = useRef<number>(0);

  useEffect(() => {
    if (!userId || !accessToken) {
      lastUserId.current = undefined;
      lastRegistered.current = 0;
      errorRetries.current = 0;
      return;
    }

    // Reset throttle when the signed-in user changes so user B registers
    // even if user A registered within the 24h window on the same device.
    if (lastUserId.current !== userId) {
      lastUserId.current = userId;
      lastRegistered.current = 0;
      errorRetries.current = 0;
    }

    // Cancellation flag: if the userId changes (user signs out or switches
    // accounts) before a registration call completes, ignore the result.
    // Without this, a stale registration could reset the throttle for the
    // wrong user.
    let cancelled = false;

    const tryRegister = () => {
      const now = Date.now();
      if (now - lastRegistered.current < THROTTLE_MS) return;
      // After hitting the retry cap, wait for cooldown then try once more.
      if (errorRetries.current >= MAX_ERROR_RETRIES) {
        if (now - lastErrorTime.current < RETRY_COOLDOWN_MS) return;
        errorRetries.current = 0;
      }
      lastRegistered.current = now;
      registerForPushNotificationsAsync()
        .then((outcome) => {
          if (cancelled) return;
          if (outcome.kind === "error") {
            // Retry on transient errors, but cap consecutive failures.
            lastRegistered.current = 0;
            errorRetries.current += 1;
            lastErrorTime.current = now;
          } else {
            // Success or non-retryable (denied/unsupported): reset counter.
            errorRetries.current = 0;
          }
        })
        .catch((err) => {
          if (cancelled) return;
          lastRegistered.current = 0;
          errorRetries.current += 1;
          lastErrorTime.current = now;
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

    return () => {
      cancelled = true;
      subscription.remove();
    };
    // S7-EC01: depend on accessToken to re-run when JWT becomes available
    // after cold-start (keychain unlock) without needing userId to change.
  }, [userId, accessToken]);
}
