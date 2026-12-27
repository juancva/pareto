// @vitest-environment node

import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockLogError, mockGetClaims } = vi.hoisted(() => ({
  mockLogError: vi.fn(),
  mockGetClaims: vi.fn(),
}));

vi.mock("@/lib/logging", () => ({ logError: mockLogError }));

import { welcomeProviderAccount } from "@/lib/auth/welcome-provider-account";

type ServerClient = Parameters<typeof welcomeProviderAccount>[0];
type ProviderSession = Parameters<typeof welcomeProviderAccount>[1];

const WELCOME_URL = "https://ref.supabase.co/functions/v1/send-welcome-email";
const MINUTE = 60_000;
const CREATED_AT = Date.parse("2026-12-01T10:00:00.250Z");
const SESSION = {
  access_token: "jwt",
  user: { id: "user-123", created_at: new Date(CREATED_AT).toISOString() },
} as ProviderSession;
const mockFetch = vi.fn<typeof fetch>();

const welcomeCalls = () => mockFetch.mock.calls.map(([url, init]) => ({ url: String(url), init }));

function signedInWith(method: string, at: number) {
  mockGetClaims.mockResolvedValue({
    data: { claims: { sub: "user-123", iat: Math.floor(at / 1000), amr: [{ method }] } },
    error: null,
  });
}

function arrive(session: ProviderSession = SESSION) {
  const { functions } = createClient("https://ref.supabase.co", "publishable-key", {
    accessToken: async () => "jwt",
    global: { fetch: mockFetch },
  });
  const supabase = { functions, auth: { getClaims: mockGetClaims } } as unknown as ServerClient;
  return welcomeProviderAccount(supabase, session);
}

const expectOneAlert = (error: string) =>
  expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
    "auth/callback",
    "The welcome email was not sent",
    { error },
    { alert: true },
  );

describe("welcomeProviderAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mockFetch);
    signedInWith("oauth", CREATED_AT);
    mockFetch.mockImplementation(async () => Response.json({ data: { sent: true }, error: null }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    ["in the same second", 0],
    ["after a slow way back", 4 * MINUTE],
  ])("asks for the email when the account was created %s", async (_case, elapsed) => {
    signedInWith("oauth", CREATED_AT + elapsed);
    await arrive();
    expect(welcomeCalls().map(({ url }) => url)).toEqual([WELCOME_URL]);
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it.each([
    ["ten minutes", 10 * MINUTE],
    ["a year", 365 * 24 * 60 * MINUTE],
  ])("asks for nothing at a sign-in %s after the account was created", async (_case, elapsed) => {
    signedInWith("oauth", CREATED_AT + elapsed);
    await arrive();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("asks for nothing after an email link", async () => {
    signedInWith("otp", CREATED_AT);
    await arrive();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("asks for nothing without a session", async () => {
    await arrive(null);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("sends the session of the user only to the welcome function, and names nobody", async () => {
    await arrive();
    const [call, ...others] = welcomeCalls();
    expect(others).toEqual([]);
    expect(call?.url).toBe(WELCOME_URL);
    expect(new Headers(call?.init?.headers).get("authorization")).toBe("Bearer jwt");
    expect(call?.init?.body).toBeUndefined();
  });

  it("reports a refused welcome email without throwing", async () => {
    mockFetch.mockImplementation(async () =>
      Response.json({ data: null, error: {} }, { status: 502 }),
    );
    await expect(arrive()).resolves.toBeUndefined();
    expectOneAlert("Edge Function returned a non-2xx status code");
  });

  it("lets the person in and raises an alert when the session cannot be read", async () => {
    mockGetClaims.mockResolvedValue({ data: null, error: new Error("keys are down") });
    await expect(arrive()).resolves.toBeUndefined();
    expect(mockFetch).not.toHaveBeenCalled();
    expectOneAlert("keys are down");
  });

  it("stops waiting for the welcome email after three seconds and reports it", async () => {
    vi.useFakeTimers();
    mockFetch.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const onDone = vi.fn();
    void arrive().then(onDone);

    await vi.advanceTimersByTimeAsync(2_900);
    expect(onDone).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(onDone).toHaveBeenCalledOnce();
    expect(mockLogError).toHaveBeenCalledOnce();
  });
});
