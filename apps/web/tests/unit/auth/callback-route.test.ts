// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const {
  mockExchangeCodeForSession,
  mockGetClaims,
  mockRpc,
  mockLogError,
  mockWelcome,
  mockRecordConsent,
  mockReadLegalPage,
  cookieJar,
} = vi.hoisted(() => ({
  mockRecordConsent: vi.fn(),
  mockReadLegalPage: vi.fn(),
  cookieJar: { shown: undefined as string | undefined, remove: vi.fn() },
  mockExchangeCodeForSession: vi.fn(),
  mockGetClaims: vi.fn(),
  mockRpc: vi.fn(),
  mockLogError: vi.fn(),
  mockWelcome: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { exchangeCodeForSession: mockExchangeCodeForSession, getClaims: mockGetClaims },
    rpc: mockRpc,
  }),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-anon-key",
    NEXT_PUBLIC_SITE_URL: "https://example.test",
    NEXT_PUBLIC_OBSERVABILITY_ENABLED: false,
  },
}));

vi.mock("@/lib/auth/welcome-provider-account", () => ({
  welcomeProviderAccount: mockWelcome,
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ rpc: mockRecordConsent }),
}));
vi.mock("@/lib/legal/get-legal-page", () => ({
  getLegalPage: vi.fn(),
  readLegalPage: mockReadLegalPage,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "shown-terms" && cookieJar.shown !== undefined
        ? { name, value: cookieJar.shown }
        : undefined,
    delete: cookieJar.remove,
  }),
}));

import { GET } from "@/app/(auth)/callback/route";

const mockRedirect = vi.mocked(redirect);

function makeRedirectThrow() {
  mockRedirect.mockImplementation((url) => {
    const error = new Error(String(url)) as Error & { digest?: string };
    error.digest = "NEXT_REDIRECT";
    throw error;
  });
}

let testsRun = 0;
const ownAddressOfThisTest = () => `203.0.113.${testsRun}`;

function makeRequest(params: Record<string, string>): NextRequest {
  const url = new URL("http://localhost:3000/callback");
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const headers = new Headers({
    "user-agent": "vitest",
    "x-forwarded-for": ownAddressOfThisTest(),
  });
  return { url: url.toString(), headers } as unknown as NextRequest;
}

describe("GET /callback", () => {
  beforeEach(() => {
    testsRun += 1;
    vi.clearAllMocks();
    makeRedirectThrow();
    cookieJar.shown = undefined;
    mockReadLegalPage.mockImplementation(async (slug: string) => ({
      version: slug === "terms" ? 3 : 2,
    }));
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "standard" } } });
  });

  it("says that sign-up is closed when the provider account is new", async () => {
    const refusal = { error: "access_denied", error_code: "signup_disabled" };
    await expect(GET(makeRequest(refusal))).rejects.toThrow("/error?reason=signup_disabled");
  });

  describe("successful code exchange", () => {
    it("redirects to DEFAULT_AUTHENTICATED_ROUTE on successful exchange", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ code: "valid-oauth-code" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/portal");
    });

    it("redirects to validated next param when provided", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ code: "valid-oauth-code", next: "/account" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/account");
    });

    it("falls back to DEFAULT_AUTHENTICATED_ROUTE when next param is an external URL", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ code: "valid-oauth-code", next: "https://evil.com" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/portal");
    });

    it("routes an admin claim to the admin dashboard", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });

      try {
        await GET(makeRequest({ code: "valid-oauth-code" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/admin/dashboard");
    });

    it.each(["/account", "/portal"])("respects an explicit %s for an admin claim", async (next) => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });

      try {
        await GET(makeRequest({ code: "valid-oauth-code", next }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith(next);
    });

    it("logs once a role that could not be read, and goes to the portal", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims
        .mockResolvedValueOnce({ data: null, error: null })
        .mockResolvedValue({ data: null, error: { message: "down", code: "XX000" } });

      await GET(makeRequest({ code: "valid-oauth-code" })).catch(() => {});

      expect(mockRedirect).toHaveBeenCalledWith("/portal");
      expect(mockLogError).toHaveBeenCalledExactlyOnceWith("auth/callback.destination", "down", {
        providerCode: "XX000",
      });
    });

    it("passes the code to exchangeCodeForSession", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ code: "pkce-code-xyz" }));
      } catch {}

      expect(mockExchangeCodeForSession).toHaveBeenCalledWith("pkce-code-xyz");
    });
  });

  describe("the welcome email", () => {
    it("is asked for with the exchanged session, before redirecting", async () => {
      const session = { access_token: "jwt" };
      mockExchangeCodeForSession.mockResolvedValue({ data: { session }, error: null });

      await GET(makeRequest({ code: "valid-oauth-code" })).catch(() => {});

      expect(mockWelcome).toHaveBeenCalledExactlyOnceWith(expect.anything(), session);
      expect(mockWelcome).toHaveBeenCalledBefore(mockRedirect);
    });

    it("is not asked for when the exchange fails", async () => {
      mockExchangeCodeForSession.mockResolvedValue({
        data: { session: null },
        error: { message: "bad", code: "bad" },
      });
      await GET(makeRequest({ code: "x" })).catch(() => {});
      expect(mockWelcome).not.toHaveBeenCalled();
    });
  });

  describe("consent of a person who came from an OAuth provider", () => {
    const LOST = "The consent was not recorded";
    const acceptedBefore = new Set<string>();

    const arrive = async (params: Record<string, string> = {}) => {
      await GET(makeRequest({ code: "valid-oauth-code", ...params })).catch(() => {});
      expect(mockRedirect).toHaveBeenCalledExactlyOnceWith("/portal");
    };
    const signedInWith = (amr: unknown) =>
      mockGetClaims.mockResolvedValue({
        data: { claims: { sub: "user-123", app_role: "standard", amr } },
        error: null,
      });
    const recorded = () =>
      mockRecordConsent.mock.calls.map(([, args]) => [args.p_slug, args.p_version]);
    const alerts = () => mockLogError.mock.calls.filter(([, message]) => message === LOST);

    beforeEach(() => {
      acceptedBefore.clear();
      signedInWith([{ method: "oauth", timestamp: 1 }]);
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: {} }, error: null });
      mockRecordConsent.mockResolvedValue({ data: null, error: null });
      mockRpc.mockImplementation(async (name: string, args: Record<string, unknown>) => {
        if (name === "get_my_actor_id") return { data: "app-actor-456", error: null };
        expect(name).toBe("check_user_consent");
        return {
          data: acceptedBefore.has(`${args.p_slug}:${args.p_version}`),
          error: null,
        };
      });
    });

    it("records the versions of the cookie", async () => {
      cookieJar.shown = "3,2";
      await arrive();
      expect(recorded()).toEqual([
        ["terms", 3],
        ["privacy", 2],
      ]);
      expect(mockRecordConsent).toHaveBeenCalledWith(
        "record_consent",
        expect.objectContaining({
          p_user_id: "app-actor-456",
          p_ip_address: ownAddressOfThisTest(),
          p_user_agent: "vitest",
        }),
      );
      expect(alerts()).toEqual([]);
    });

    it("records only what the person had not accepted yet", async () => {
      cookieJar.shown = "3,2";
      acceptedBefore.add("terms:3");
      await arrive();
      expect(recorded()).toEqual([["privacy", 2]]);
    });

    it.each([undefined, "3,2", "2,2"])(
      "records nothing and stays quiet when both are accepted already, with the cookie %s",
      async (shown) => {
        cookieJar.shown = shown;
        acceptedBefore.add("terms:3").add("privacy:2");
        await arrive();
        expect(recorded()).toEqual([]);
        expect(alerts()).toEqual([]);
      },
    );

    it.each([undefined, "", "2,2", "2,3", "3"])(
      "records nothing and raises an alert for a person without consent, with the cookie %s",
      async (shown) => {
        cookieJar.shown = shown;
        await arrive();
        expect(recorded()).toEqual([]);
        expect(alerts()).toEqual([["auth/callback", LOST, expect.anything(), { alert: true }]]);
      },
    );

    it("never takes the versions from the address", async () => {
      await arrive({ consent: "3,2", "shown-terms": "3,2" });
      expect(recorded()).toEqual([]);
      expect(alerts()).toHaveLength(1);
    });

    it.each([
      ["an email link", [{ method: "email/signup", timestamp: 1 }]],
      ["a magic link", [{ method: "magiclink", timestamp: 1 }]],
      ["a session that does not say how it started", undefined],
    ])("ignores the cookie for %s", async (_case, amr) => {
      cookieJar.shown = "3,2";
      signedInWith(amr);
      await arrive();
      expect(recorded()).toEqual([]);
      expect(alerts()).toEqual([]);
    });

    it("asks for nothing while the pages are not published", async () => {
      mockReadLegalPage.mockResolvedValue(null);
      await arrive();
      expect(recorded()).toEqual([]);
      expect(alerts()).toEqual([]);
    });

    it("raises an alert when a page was unpublished after the button showed the terms", async () => {
      cookieJar.shown = "3,2";
      mockReadLegalPage.mockResolvedValue(null);
      await arrive();
      expect(recorded()).toEqual([]);
      expect(alerts()).toEqual([
        ["auth/callback", LOST, expect.objectContaining({ versions: "3,2" }), { alert: true }],
      ]);
    });

    it.each([
      [
        "the database refuses it",
        () => mockRecordConsent.mockResolvedValue({ error: { message: "refused" } }),
      ],
      [
        "the earlier consent cannot be read",
        () => mockRpc.mockResolvedValue({ data: null, error: { message: "down" } }),
      ],
      [
        "the session cannot be read",
        () => mockGetClaims.mockResolvedValue({ data: null, error: { message: "down" } }),
      ],
      ["the versions cannot be read", () => mockReadLegalPage.mockRejectedValue(new Error("down"))],
    ])("lets the person in and raises an alert when %s", async (_case, fail) => {
      cookieJar.shown = "3,2";
      fail();
      await arrive();
      expect(alerts().length).toBeGreaterThan(0);
    });

    it.each([
      ["signs in", { code: "x" }, null],
      ["fails", { code: "x" }, { message: "bad", code: "bad" }],
      ["comes back without a code", {}, null],
    ])("clears the cookie when the person %s", async (_case, params, error) => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error });
      await GET(makeRequest(params as Record<string, string>)).catch(() => {});
      expect(cookieJar.remove).toHaveBeenCalledExactlyOnceWith({
        name: "shown-terms",
        path: "/callback",
      });
    });
  });

  describe("failed code exchange", () => {
    it("redirects to /error?reason=oauth-failed when exchange returns an error", async () => {
      mockExchangeCodeForSession.mockResolvedValue({
        error: { message: "Code already used", code: "bad_oauth_code" },
      });

      try {
        await GET(makeRequest({ code: "used-code" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=oauth-failed");
    });

    it("logs the exchange error before redirecting", async () => {
      mockExchangeCodeForSession.mockResolvedValue({
        error: { message: "OAuth provider error", code: "provider_error" },
      });

      try {
        await GET(makeRequest({ code: "bad-code" }));
      } catch {}

      expect(mockLogError).toHaveBeenCalledWith(
        "auth/callback",
        "OAuth provider error",
        expect.anything(),
        { alert: false },
      );
    });

    it.each([
      ["did not answer", new AuthRetryableFetchError("raw", 0), "unavailable"],
      ["is down", new AuthRetryableFetchError("raw", 503), "unavailable"],
      ["is busy", new AuthApiError("raw", 429, "over_request_rate_limit"), "rate-limited"],
    ])("never blames the sign-in when Supabase %s", async (_state, error, reason) => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error });
      await expect(GET(makeRequest({ code: "x" }))).rejects.toThrow(`/error?reason=${reason}`);
      const alert = reason === "unavailable";
      expect(mockLogError).toHaveBeenLastCalledWith("auth/callback", "raw", expect.anything(), {
        alert,
      });
    });
  });

  describe("missing code param", () => {
    it.each([
      ["access_denied", "access_denied"],
      ["server_error", "unavailable"],
      ["temporarily_unavailable", "unavailable"],
      ["anything_else", "oauth-failed"],
    ])("explains the refusal %s of the provider", async (error, reason) => {
      await expect(GET(makeRequest({ error }))).rejects.toThrow(`/error?reason=${reason}`);
      expect(mockLogError).toHaveBeenLastCalledWith("auth/callback", "Missing OAuth code", {
        error,
      });
    });

    it("redirects to /error?reason=invalid-params when code is missing", async () => {
      try {
        await GET(makeRequest({}));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("never sends Supabase a code with a character that no code has", async () => {
      await expect(GET(makeRequest({ code: "ab\u0000" }))).rejects.toThrow(
        "/error?reason=invalid-params",
      );
      expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
    });

    it("does not call exchangeCodeForSession when code is missing", async () => {
      try {
        await GET(makeRequest({}));
      } catch {}

      expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
    });

    it("logs the missing code error", async () => {
      try {
        await GET(makeRequest({}));
      } catch {}

      expect(mockLogError).toHaveBeenCalledWith(
        "auth/callback",
        "Missing OAuth code",
        expect.anything(),
      );
    });
  });
});
