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

const SAVED = [
  { key: "app_name", value: "Acme", is_public: true },
  { key: "support_email", value: "hello@pareto.dev", is_public: true },
  { key: "auth_magic_link_enabled", value: false, is_public: true },
];
const DEFAULTS = {
  appName: FALLBACK_APP_NAME,
  supportEmail: "support@example.test",
  magicLinkEnabled: true,
};
const TIMEOUT = { data: null, error: { message: "timeout", code: "57014" } };

it("reads the public settings that an admin saved", async () => {
  mockRpc.mockResolvedValue({ data: SAVED, error: null });
  expect(await getPublicAppSettings()).toEqual({
    appName: "Acme",
    supportEmail: "hello@pareto.dev",
    magicLinkEnabled: false,
  });
  expect(mockRpc).toHaveBeenCalledExactlyOnceWith("get_public_app_settings");
});

it.each([
  ["nothing is saved", []],
  ["the reply is empty", null],
  [
    "the saved values have the wrong type",
    [
      { key: "app_name", value: { en: "Acme" }, is_public: true },
      { key: "support_email", value: 42, is_public: true },
      { key: "auth_magic_link_enabled", value: "off", is_public: true },
    ],
  ],
])("shows the defaults when %s", async (_when, data) => {
  mockRpc.mockResolvedValue({ data, error: null });
  expect(await getPublicAppSettings()).toEqual(DEFAULTS);
  expect(mockLogError).not.toHaveBeenCalled();
});

it("shows the defaults and logs the cause when the database fails", async () => {
  mockRpc.mockResolvedValue(TIMEOUT);
  expect(await getPublicAppSettings()).toEqual(DEFAULTS);
  expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
    "settings.get_public_app_settings",
    "timeout",
    { code: "57014" },
  );
});

describe("a database failure is not remembered", () => {
  it("reads the settings again after ten seconds, and keeps those", async () => {
    mockRpc.mockResolvedValueOnce(TIMEOUT);
    mockRpc.mockResolvedValue({ data: SAVED, error: null });

    expect((await getPublicAppSettings()).appName).toBe(FALLBACK_APP_NAME);
    letTimePass(TEN_SECONDS);
    expect((await getPublicAppSettings()).appName).toBe("Acme");
    await getPublicAppSettings();

    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it("neither asks the database nor logs again within ten seconds of a failure", async () => {
    mockRpc.mockResolvedValue(TIMEOUT);

    await getPublicAppSettings();
    letTimePass(TEN_SECONDS - 1);
    expect((await getPublicAppSettings()).appName).toBe(FALLBACK_APP_NAME);

    expect(mockRpc).toHaveBeenCalledOnce();
    expect(mockLogError).toHaveBeenCalledOnce();
  });

  it("gives a static page that shows the defaults seconds to live, not minutes", async () => {
    mockRpc.mockResolvedValue({ data: SAVED, error: null });
    await getPublicAppSettings();
    expect(Math.min(...lifetimesUsed)).toBe(300);

    cachedResults.clear();
    mockRpc.mockResolvedValue(TIMEOUT);
    await getPublicAppSettings();
    expect(Math.min(...lifetimesUsed)).toBe(10);
  });
});
