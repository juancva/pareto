import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { resolveRedirectByRole } from "@/lib/auth/redirect-by-role";
import { ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/routes";
import { RAW_PROFILE } from "../../utils/raw-profile";

const FALLBACK = PORTAL_ROUTES.dashboard;

function makeClient(rpcResult: unknown) {
  return {
    rpc: vi.fn().mockResolvedValue(rpcResult),
  } as never;
}

function makeClientThatThrows(err: Error) {
  return {
    rpc: vi.fn().mockRejectedValue(err),
  } as never;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("resolveRedirectByRole", () => {
  describe("role-based routing", () => {
    it("returns admin dashboard route for admin user", async () => {
      const client = makeClient({ data: { ...RAW_PROFILE, app_role: "admin" }, error: null });

      const promise = resolveRedirectByRole(client, FALLBACK);
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result).toBe(ADMIN_ROUTES.dashboard);
    });

    it("returns fallback for standard user", async () => {
      const client = makeClient({ data: RAW_PROFILE, error: null });

      const promise = resolveRedirectByRole(client, FALLBACK);
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result).toBe(FALLBACK);
    });

    it("returns fallback for unknown role", async () => {
      const client = makeClient({ data: { ...RAW_PROFILE, app_role: "viewer" }, error: null });

      const promise = resolveRedirectByRole(client, FALLBACK);
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result).toBe(FALLBACK);
    });
  });

  describe("error handling", () => {
    it("returns fallback when RPC returns an error object", async () => {
      const client = makeClient({ data: null, error: { message: "permission denied" } });

      const promise = resolveRedirectByRole(client, FALLBACK);
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result).toBe(FALLBACK);
    });

    it("returns fallback when RPC throws", async () => {
      const client = makeClientThatThrows(new Error("Network error"));

      const promise = resolveRedirectByRole(client, FALLBACK);
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result).toBe(FALLBACK);
    });

    it("returns fallback when profile data is null", async () => {
      const client = makeClient({ data: null, error: null });

      const promise = resolveRedirectByRole(client, FALLBACK);
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result).toBe(FALLBACK);
    });
  });

  describe("timeout", () => {
    it("returns fallback when RPC takes longer than 10 seconds", async () => {
      const neverResolves = new Promise(() => {});
      const client = { rpc: vi.fn().mockReturnValue(neverResolves) } as never;

      const promise = resolveRedirectByRole(client, FALLBACK);

      vi.advanceTimersByTime(10_001);
      const result = await promise;

      expect(result).toBe(FALLBACK);
    });

    it("resolves with admin route before timeout when RPC is fast", async () => {
      const client = makeClient({ data: { ...RAW_PROFILE, app_role: "admin" }, error: null });

      const promise = resolveRedirectByRole(client, FALLBACK);
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result).toBe(ADMIN_ROUTES.dashboard);
    });
  });

  describe("custom fallback", () => {
    it("returns the provided custom fallback URL for non-admin users", async () => {
      const customFallback = "/custom/start";
      const client = makeClient({ data: RAW_PROFILE, error: null });

      const promise = resolveRedirectByRole(client, customFallback);
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result).toBe(customFallback);
    });
  });
});
