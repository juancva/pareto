/**
 * P1: getBrand — brand SSoT for server-side email rendering.
 * Reads app_name / support_email from get_public_app_settings() and derives
 * dashboardUrl from env. Covers: happy path, missing-row throw, empty fallback,
 * RPC error throw, missing support_email.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockLogError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockLogError: vi.fn(),
}));

vi.mock("server-only", () => ({}));

// react cache() memoizes by args; with zero args it would return the FIRST
// result for every test. Replace it with identity so each getBrand() re-runs
// against the current mock.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

vi.mock("@/lib/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" },
}));

vi.mock("@/lib/logging", () => ({ logError: mockLogError }));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ rpc: mockRpc }),
}));

import { getBrand } from "@/lib/email/get-brand";

describe("getBrand", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns brand from app_settings rows + env dashboardUrl", async () => {
    mockRpc.mockResolvedValue({
      data: [
        { key: "app_name", value: "Acme" },
        { key: "support_email", value: "support@acme.com" },
      ],
      error: null,
    });

    const brand = await getBrand();
    expect(brand).toEqual({
      appName: "Acme",
      supportEmail: "support@acme.com",
      dashboardUrl: "https://app.example.com",
    });
  });

  it("throws when the app_name row is missing entirely", async () => {
    mockRpc.mockResolvedValue({
      data: [{ key: "support_email", value: "support@acme.com" }],
      error: null,
    });

    await expect(getBrand()).rejects.toThrow(/app_name row missing/);
  });

  it("throws when the RPC returns an error", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom" } });

    await expect(getBrand()).rejects.toThrow(/failed to load app_settings: boom/);
  });

  it("falls back to 'App' and logs when app_name is present but empty", async () => {
    mockRpc.mockResolvedValue({
      data: [
        { key: "app_name", value: "   " },
        { key: "support_email", value: "support@acme.com" },
      ],
      error: null,
    });

    const brand = await getBrand();
    expect(brand.appName).toBe("App");
    expect(mockLogError).toHaveBeenCalledWith(
      "brand",
      expect.stringContaining("[brand:critical]"),
      expect.objectContaining({ key: "app_name" }),
    );
  });

  it("returns empty supportEmail when the support_email row is absent", async () => {
    mockRpc.mockResolvedValue({
      data: [{ key: "app_name", value: "Acme" }],
      error: null,
    });

    const brand = await getBrand();
    expect(brand.supportEmail).toBe("");
    expect(brand.appName).toBe("Acme");
  });
});
