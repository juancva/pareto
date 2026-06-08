/**
 * P1: getBrand — brand SSoT for server-side email rendering.
 * Reads app_name / support_email / postal_address from get_public_app_settings(),
 * derives dashboardUrl from env, and derives the email logoUrl as a CONSTANT from
 * NEXT_PUBLIC_SUPABASE_URL (ADR-0130; the logo is a fixed Storage asset, not a setting).
 * Covers: happy path, missing-row throw, empty fallback, RPC error throw,
 * missing support_email, and email-logo URL derivation.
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
  env: {
    NEXT_PUBLIC_SITE_URL: "https://app.example.com",
    NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co",
    // "true" routes to Mailpit, so the local-Storage guard never warns in tests.
    LOCAL_EMAIL_CAPTURE: "true",
  },
}));

vi.mock("@/lib/logging", () => ({ logError: mockLogError }));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ rpc: mockRpc }),
}));

import { getBrand, buildEmailLogoUrl } from "@/lib/email/get-brand";

const EXPECTED_LOGO_URL =
  "https://ref.supabase.co/storage/v1/object/public/app-assets/branding/email-logo.png";

describe("buildEmailLogoUrl", () => {
  it("builds the public Storage URL from a base URL", () => {
    expect(buildEmailLogoUrl("https://ref.supabase.co")).toBe(EXPECTED_LOGO_URL);
  });

  it("trims a trailing slash so the path never doubles up", () => {
    expect(buildEmailLogoUrl("https://ref.supabase.co/")).toBe(EXPECTED_LOGO_URL);
  });

  it("rewrites the local Docker gateway host so host email clients can resolve it", () => {
    expect(buildEmailLogoUrl("http://kong:8000")).toBe(
      "http://127.0.0.1:54321/storage/v1/object/public/app-assets/branding/email-logo.png",
    );
  });

  it("returns undefined for an empty/absent base URL (wordmark fallback)", () => {
    expect(buildEmailLogoUrl("")).toBeUndefined();
    expect(buildEmailLogoUrl("   ")).toBeUndefined();
    expect(buildEmailLogoUrl(null)).toBeUndefined();
    expect(buildEmailLogoUrl(undefined)).toBeUndefined();
  });
});

describe("getBrand", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns brand from app_settings rows + env dashboardUrl + derived logoUrl", async () => {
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
      logoUrl: EXPECTED_LOGO_URL,
    });
  });

  it("derives logoUrl from NEXT_PUBLIC_SUPABASE_URL, never from a DB row", async () => {
    // A stray logo_url row in the DB must be ignored (it is no longer a setting).
    mockRpc.mockResolvedValue({
      data: [
        { key: "app_name", value: "Acme" },
        { key: "logo_url", value: "/should-be-ignored.png" },
      ],
      error: null,
    });

    const brand = await getBrand();
    expect(brand.logoUrl).toBe(EXPECTED_LOGO_URL);
  });

  it("returns postalAddress when present and trims it", async () => {
    mockRpc.mockResolvedValue({
      data: [
        { key: "app_name", value: "Acme" },
        { key: "postal_address", value: "  123 Main St  " },
      ],
      error: null,
    });

    const brand = await getBrand();
    expect(brand.postalAddress).toBe("123 Main St");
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
