// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockLogError, cachedResults, lifetimesUsed } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockLogError: vi.fn(),
  cachedResults: new Map<string, unknown>(),
  lifetimesUsed: new Set<number>(),
}));

vi.mock("next/cache", () => ({
  unstable_cache:
    (fn: () => Promise<unknown>, [key]: [string], { revalidate }: { revalidate: number }) =>
    async () => {
      lifetimesUsed.add(revalidate);
      if (!cachedResults.has(key)) cachedResults.set(key, await fn());
      return cachedResults.get(key);
    },
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/supabase/anon", () => ({
  createAnonServerClient: () => ({
    rpc: mockRpc,
  }),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

const TEN_SECONDS = 10_000;

vi.useFakeTimers({ toFake: ["Date"] });
const letTimePass = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(() => {
  letTimePass(TEN_SECONDS);
  vi.clearAllMocks();
  cachedResults.clear();
  lifetimesUsed.clear();
  mockLogError.mockResolvedValue(undefined);
});

import { FALLBACK_APP_NAME, getPublicAppSettings } from "@/lib/settings/get-public-app-settings";

const MOCK_SETTINGS = [
  { key: "app_name", value: "Pareto", is_public: true },
  { key: "support_email", value: "hello@pareto.dev", is_public: true },
];

describe("getPublicAppSettings", () => {
  describe("happy path", () => {
    it("returns raw settings array and extracts supportEmail + appName", async () => {
      mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });

      const result = await getPublicAppSettings();

      expect(result.raw).toEqual(MOCK_SETTINGS);
      expect(result.supportEmail).toBe("hello@pareto.dev");
      expect(result.appName).toBe(FALLBACK_APP_NAME);
    });

    it("returns the full raw array from the RPC", async () => {
      mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });

      const result = await getPublicAppSettings();

      expect(result.raw).toHaveLength(2);
      expect(result.raw[0]).toEqual(expect.objectContaining({ key: "app_name" }));
    });
  });

  describe("supportEmail extraction", () => {
    it("extracts support_email from the settings array", async () => {
      mockRpc.mockResolvedValue({
        data: [{ key: "support_email", value: "ops@example.com", is_public: true }],
        error: null,
      });

      const result = await getPublicAppSettings();

      expect(result.supportEmail).toBe("ops@example.com");
    });

    it("falls back to default support email when support_email row is absent", async () => {
      mockRpc.mockResolvedValue({
        data: [{ key: "app_name", value: "Pareto", is_public: true }],
        error: null,
      });

      const result = await getPublicAppSettings();

      expect(result.supportEmail).toBe("support@example.com");
    });

    it("falls back to default support email when raw array is empty", async () => {
      mockRpc.mockResolvedValue({ data: [], error: null });

      const result = await getPublicAppSettings();

      expect(result.supportEmail).toBe("support@example.com");
    });
  });

  describe("appName extraction", () => {
    it("extracts app_name from the settings array", async () => {
      mockRpc.mockResolvedValue({
        data: [{ key: "app_name", value: "Acme Inc", is_public: true }],
        error: null,
      });

      const result = await getPublicAppSettings();

      expect(result.appName).toBe("Acme Inc");
    });

    it("falls back to the name in the code when app_name row is absent", async () => {
      mockRpc.mockResolvedValue({
        data: [{ key: "support_email", value: "x@y.com", is_public: true }],
        error: null,
      });

      const result = await getPublicAppSettings();

      expect(result.appName).toBe(FALLBACK_APP_NAME);
    });

    it("falls back to the name in the code when raw array is empty", async () => {
      mockRpc.mockResolvedValue({ data: [], error: null });

      const result = await getPublicAppSettings();

      expect(result.appName).toBe(FALLBACK_APP_NAME);
    });
  });

  it("shows the defaults instead of a name or an email that is not text", async () => {
    mockRpc.mockResolvedValue({
      data: [
        { key: "app_name", value: { en: "Acme" }, is_public: true },
        { key: "support_email", value: 42, is_public: true },
      ],
      error: null,
    });

    const result = await getPublicAppSettings();

    expect(result.appName).toBe(FALLBACK_APP_NAME);
    expect(result.supportEmail).toBe("support@example.com");
  });

  describe("RPC error fallback", () => {
    it("returns empty raw array, default supportEmail and default appName on RPC error (does NOT throw)", async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "RLS denied", code: "PGRST301" },
      });

      await expect(getPublicAppSettings()).resolves.not.toThrow();

      const result = await getPublicAppSettings();

      expect(result.raw).toEqual([]);
      expect(result.supportEmail).toBe("support@example.com");
      expect(result.appName).toBe(FALLBACK_APP_NAME);
    });

    it("calls logError when RPC returns an error", async () => {
      mockRpc.mockResolvedValue({ data: null, error: { message: "timeout", code: "57014" } });

      await getPublicAppSettings();

      expect(mockLogError).toHaveBeenCalledWith(
        "settings.get_public_app_settings",
        "timeout",
        expect.objectContaining({ code: "57014" }),
      );
    });

    it("returns empty raw array when data is null without an error field", async () => {
      mockRpc.mockResolvedValue({ data: null, error: null });

      const result = await getPublicAppSettings();

      expect(result.raw).toEqual([]);
    });
  });

  describe("a database failure is not remembered", () => {
    it("reads the settings again after ten seconds, and keeps those", async () => {
      mockRpc.mockResolvedValueOnce({ data: null, error: { message: "timeout", code: "57014" } });
      mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });

      expect((await getPublicAppSettings()).raw).toEqual([]);
      letTimePass(TEN_SECONDS);
      expect((await getPublicAppSettings()).raw).toEqual(MOCK_SETTINGS);
      await getPublicAppSettings();

      expect(mockRpc).toHaveBeenCalledTimes(2);
    });

    it("neither asks the database nor logs again within ten seconds of a failure", async () => {
      mockRpc.mockResolvedValue({ data: null, error: { message: "timeout", code: "57014" } });

      await getPublicAppSettings();
      letTimePass(TEN_SECONDS - 1);
      expect((await getPublicAppSettings()).raw).toEqual([]);

      expect(mockRpc).toHaveBeenCalledOnce();
      expect(mockLogError).toHaveBeenCalledOnce();
    });

    it("gives a static page that shows the defaults seconds to live, not minutes", async () => {
      mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });
      await getPublicAppSettings();
      expect(Math.min(...lifetimesUsed)).toBe(300);

      cachedResults.clear();
      mockRpc.mockResolvedValue({ data: null, error: { message: "timeout", code: "57014" } });
      await getPublicAppSettings();
      expect(Math.min(...lifetimesUsed)).toBe(10);
    });
  });

  describe("cache-safe (anon client, no cookies)", () => {
    it("calls the anon RPC (not the user-scoped client)", async () => {
      mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });

      await getPublicAppSettings();

      expect(mockRpc).toHaveBeenCalledWith("get_public_app_settings");
    });
  });

  describe("magicLinkEnabled extraction", () => {
    it("extracts a false flag from the settings array", async () => {
      mockRpc.mockResolvedValue({
        data: [{ key: "auth_magic_link_enabled", value: false, is_public: true }],
        error: null,
      });

      const result = await getPublicAppSettings();

      expect(result.magicLinkEnabled).toBe(false);
    });

    it("extracts a true flag from the settings array", async () => {
      mockRpc.mockResolvedValue({
        data: [{ key: "auth_magic_link_enabled", value: true, is_public: true }],
        error: null,
      });

      const result = await getPublicAppSettings();

      expect(result.magicLinkEnabled).toBe(true);
    });

    it("fails open (true) when the row is absent", async () => {
      mockRpc.mockResolvedValue({ data: MOCK_SETTINGS, error: null });

      const result = await getPublicAppSettings();

      expect(result.magicLinkEnabled).toBe(true);
    });

    it("fails open (true) when the value is malformed (non-boolean)", async () => {
      mockRpc.mockResolvedValue({
        data: [{ key: "auth_magic_link_enabled", value: "off", is_public: true }],
        error: null,
      });

      const result = await getPublicAppSettings();

      expect(result.magicLinkEnabled).toBe(true);
    });

    it("fails open (true) on RPC error", async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: { message: "RLS denied", code: "PGRST301" },
      });

      const result = await getPublicAppSettings();

      expect(result.magicLinkEnabled).toBe(true);
    });
  });
});
