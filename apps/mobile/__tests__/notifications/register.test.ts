/**
 * @priority P0
 * @domain notifications
 * @covers registerForPushNotificationsAsync: permissions, token retrieval, RPC upsert
 */
import { createClient } from "@blueprint/db";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";

import { registerForPushNotificationsAsync } from "@/lib/notifications/register";

const supabase = (createClient as jest.Mock)();
const mockRpc = supabase.rpc as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: "granted" });
  (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValue({ status: "granted" });
  (Notifications.getExpoPushTokenAsync as jest.Mock).mockResolvedValue({
    data: "ExponentPushToken[test-token]",
  });
  // Pre-populate device id in SecureStore mock so getOrCreateDeviceId returns
  // a stable value without needing expo-crypto (not mocked in this project).
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue("test-device-uuid-1234");
  mockRpc.mockResolvedValue({ data: null, error: null });
});

describe("registerForPushNotificationsAsync", () => {
  it("requests permissions and registers token via RPC", async () => {
    const outcome = await registerForPushNotificationsAsync();

    expect(outcome).toEqual({ kind: "ok", token: "ExponentPushToken[test-token]" });
    expect(Notifications.getPermissionsAsync).toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledWith("register_push_token", {
      p_token: "ExponentPushToken[test-token]",
      p_platform: expect.any(String),
      p_device_id: "test-device-uuid-1234",
    });
  });

  it("requests permission when not already granted", async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "undetermined" });

    await registerForPushNotificationsAsync();

    expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
  });

  it("returns denied outcome when permission denied", async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "denied" });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "denied" });

    const outcome = await registerForPushNotificationsAsync();

    expect(outcome).toEqual({ kind: "denied" });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns error outcome when getExpoPushTokenAsync fails", async () => {
    (Notifications.getExpoPushTokenAsync as jest.Mock).mockRejectedValueOnce(
      new Error("Token error")
    );

    const outcome = await registerForPushNotificationsAsync();

    expect(outcome).toEqual({ kind: "error" });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns error outcome when RPC fails (triggers retry on next foreground)", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "RPC failed" } });

    const outcome = await registerForPushNotificationsAsync();

    // RPC failure returns error outcome so usePushRegistration resets the throttle and retries.
    expect(outcome).toEqual({ kind: "error" });
  });
});
