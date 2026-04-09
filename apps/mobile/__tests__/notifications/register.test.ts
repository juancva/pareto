/**
 * @priority P0
 * @domain notifications
 * @covers registerForPushNotificationsAsync: permissions, token retrieval, RPC upsert
 */
import { createClient } from "@blueprint/db";
import * as Notifications from "expo-notifications";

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
  mockRpc.mockResolvedValue({ data: null, error: null });
});

describe("registerForPushNotificationsAsync", () => {
  it("requests permissions and registers token via RPC", async () => {
    const token = await registerForPushNotificationsAsync();

    expect(token).toBe("ExponentPushToken[test-token]");
    expect(Notifications.getPermissionsAsync).toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledWith("register_push_token", {
      p_token: "ExponentPushToken[test-token]",
      p_platform: expect.any(String),
      p_device_id: expect.anything(),
    });
  });

  it("requests permission when not already granted", async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "undetermined" });

    await registerForPushNotificationsAsync();

    expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
  });

  it("returns null when permission denied", async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "denied" });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: "denied" });

    const token = await registerForPushNotificationsAsync();

    expect(token).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns null when getExpoPushTokenAsync fails", async () => {
    (Notifications.getExpoPushTokenAsync as jest.Mock).mockRejectedValueOnce(
      new Error("Token error")
    );

    const token = await registerForPushNotificationsAsync();

    expect(token).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("still returns token when RPC fails (non-blocking)", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "RPC failed" } });

    const token = await registerForPushNotificationsAsync();

    // Token is returned even if server-side registration fails
    expect(token).toBe("ExponentPushToken[test-token]");
  });
});
