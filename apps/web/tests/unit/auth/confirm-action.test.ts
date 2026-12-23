import { afterEach, describe, it, expect, vi, beforeEach } from "vitest";
import { redirect } from "next/navigation";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const { mockVerifyOtp, mockGetClaims, mockRpc, mockLogError, mockCompleteSignup, mockSignOut } =
  vi.hoisted(() => ({
    mockVerifyOtp: vi.fn(),
    mockGetClaims: vi.fn(),
    mockRpc: vi.fn(),
    mockLogError: vi.fn(),
    mockCompleteSignup: vi.fn(),
    mockSignOut: vi.fn(),
  }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { verifyOtp: mockVerifyOtp, getClaims: mockGetClaims, signOut: mockSignOut },
    rpc: mockRpc,
  }),
}));

let requestHeaders = new Headers({ "user-agent": "vitest" });
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(requestHeaders) }));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

vi.mock("@/lib/auth/complete-signup", () => ({
  completeSignup: mockCompleteSignup,
}));

import { confirmEmailLinkAction } from "@/lib/auth/confirm-action";

const mockRedirect = vi.mocked(redirect);

function makeRedirectThrow() {
  mockRedirect.mockImplementation((url) => {
    const error = new Error(String(url)) as Error & { digest?: string };
    error.digest = "NEXT_REDIRECT";
    throw error;
  });
}

function makeForm(params: Record<string, string>): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.set(k, v);
  return form;
}

const confirmLink = (form: FormData) => confirmEmailLinkAction(null, form);

describe("confirmEmailLinkAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    makeRedirectThrow();
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "standard" } } });
  });

  describe("successful OTP verification", () => {
    beforeEach(() => mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null }));

    it.each([
      ["signup", "/portal/dashboard"],
      ["recovery", "/update-password?recovery=1"],
      ["invite", "/portal/dashboard"],
      ["magiclink", "/portal/dashboard"],
      ["email", "/portal/dashboard"],
    ])("hands the browser the destination of a %s link", async (type, destination) => {
      expect(await confirmLink(makeForm({ token_hash: "hash", type }))).toEqual({ destination });
      expect(mockRedirect).not.toHaveBeenCalled();
    });

    it("keeps an internal next address", async () => {
      const form = makeForm({ token_hash: "hash", type: "signup", next: "/portal/account" });
      expect(await confirmLink(form)).toEqual({ destination: "/portal/account" });
    });

    it.each([
      ["signup", "/portal/dashboard"],
      ["recovery", "/update-password?recovery=1"],
    ])("never hands out an external next address for %s", async (type, destination) => {
      const form = makeForm({ token_hash: "hash", type, next: "https://evil.com" });
      expect(await confirmLink(form)).toEqual({ destination });
    });

    it.each([
      ["signup", "/admin/dashboard"],
      ["recovery", "/update-password?recovery=1"],
    ])("sends an admin with a %s link to %s (ADR-0129)", async (type, destination) => {
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });
      expect(await confirmLink(makeForm({ token_hash: "hash", type }))).toEqual({ destination });
    });
  });

  describe("a visitor who tries links at random", () => {
    const from = (address: string) => new Headers({ "x-forwarded-for": address });
    const attempt = () => confirmLink(makeForm({ token_hash: "junk", type: "recovery" }));

    beforeEach(() =>
      mockVerifyOtp.mockResolvedValue({
        data: {},
        error: { code: "otp_expired", message: "expired" },
      }),
    );
    afterEach(() => {
      requestHeaders = new Headers({ "user-agent": "vitest" });
    });

    it("stops reaching Supabase after five failures at once, without blocking anyone else", async () => {
      requestHeaders = from("203.0.113.7");
      const results = await Promise.allSettled(Array.from({ length: 20 }, attempt));
      const blocked = results.filter((result) =>
        String((result as PromiseRejectedResult).reason).includes("rate-limited"),
      );
      expect(blocked).toHaveLength(15);
      expect(mockVerifyOtp).toHaveBeenCalledTimes(5);

      requestHeaders = from("203.0.113.8");
      await expect(attempt()).rejects.toThrow("/error?reason=otp-failed");
    });

    it("does not count the links that work", async () => {
      requestHeaders = from("203.0.113.9");
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
      for (let call = 0; call < 8; call += 1) await attempt();
      expect(mockVerifyOtp).toHaveBeenCalledTimes(8);
    });

    it.each([
      ["did not answer", "203.0.113.10", new AuthRetryableFetchError("raw", 0), "unavailable"],
      ["is down", "203.0.113.11", new AuthRetryableFetchError("raw", 503), "unavailable"],
      [
        "is busy",
        "203.0.113.12",
        new AuthApiError("raw", 429, "over_request_rate_limit"),
        "rate-limited",
      ],
    ])(
      "never blames or counts the link when Supabase %s",
      async (_state, address, error, reason) => {
        requestHeaders = from(address);
        mockVerifyOtp.mockResolvedValue({ data: {}, error });
        for (let call = 0; call < 8; call += 1) {
          await expect(attempt()).rejects.toThrow(`/error?reason=${reason}`);
        }
        expect(mockVerifyOtp).toHaveBeenCalledTimes(8);
        const alert = reason === "unavailable";
        expect(mockLogError).toHaveBeenLastCalledWith("auth/confirm", "raw", expect.anything(), {
          alert,
        });
      },
    );

    it("blocks nobody when the address is unknown", async () => {
      requestHeaders = new Headers({ "user-agent": "vitest" });
      for (let call = 0; call < 8; call += 1) {
        await expect(attempt()).rejects.toThrow("/error?reason=otp-failed");
      }
    });
  });

  describe("other sessions after an email change", () => {
    const confirmEmailChange = async () => {
      const session = { access_token: "jwt" };
      mockVerifyOtp.mockResolvedValue({ data: { session }, error: null });
      return confirmLink(makeForm({ token_hash: "hash", type: "email_change" }));
    };

    it("closes them once the change is confirmed", async () => {
      mockSignOut.mockResolvedValue({ error: null });
      expect(await confirmEmailChange()).toEqual({ destination: "/portal/dashboard" });
      expect(mockSignOut).toHaveBeenCalledExactlyOnceWith({ scope: "others" });
    });

    it("waits for the other address after the first link of a secure change", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { user: null, session: null }, error: null });
      const form = makeForm({ token_hash: "hash", type: "email_change" });
      expect(await confirmLink(form)).toEqual({ otherAddressPending: true });
      expect(mockSignOut).not.toHaveBeenCalled();
    });

    it("alerts when they stay open, and still lets the person in", async () => {
      mockSignOut.mockResolvedValue({ error: { message: "service down" } });
      expect(await confirmEmailChange()).toEqual({ destination: "/portal/dashboard" });
      expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
        "auth/confirm",
        expect.stringContaining("service down"),
        {},
        { alert: true },
      );
    });

    it("leaves other sessions open for a sign-in link", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
      await confirmLink(makeForm({ token_hash: "hash", type: "magiclink" })).catch(() => {});
      expect(mockSignOut).not.toHaveBeenCalled();
    });
  });

  describe("signup completion", () => {
    it.each(["signup", "email", "invite"])("completes the signup for type %s", async (type) => {
      const session = { access_token: "jwt" };
      mockVerifyOtp.mockResolvedValue({ data: { session }, error: null });
      const form = makeForm({ token_hash: "hash", type, consent: "1", welcome: "1" });

      await confirmLink(form).catch(() => {});

      expect(mockCompleteSignup).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ requestHeaders, session, source: "auth/confirm" }),
      );
      const { flags } = mockCompleteSignup.mock.calls[0]?.[0] as { flags: URLSearchParams };
      expect(flags.get("consent")).toBe("1");
      expect(flags.get("welcome")).toBe("1");
    });

    it.each(["recovery", "magiclink", "email_change"])(
      "ignores the signup flags for type %s",
      async (type) => {
        mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
        await confirmLink(makeForm({ token_hash: "hash", type, consent: "1", welcome: "1" })).catch(
          () => {},
        );
        expect(mockCompleteSignup).not.toHaveBeenCalled();
      },
    );

    it("does not complete the signup when verification fails", async () => {
      mockVerifyOtp.mockResolvedValue({
        data: { session: null },
        error: { message: "Token has expired" },
      });
      await confirmLink(
        makeForm({ token_hash: "hash", type: "signup", consent: "1", welcome: "1" }),
      ).catch(() => {});
      expect(mockCompleteSignup).not.toHaveBeenCalled();
    });
  });

  describe("failed OTP verification", () => {
    it.each(["recovery", "invite"])("offers no new link for a failed %s link", async (type) => {
      mockVerifyOtp.mockResolvedValue({ error: { message: "Token has expired" } });

      try {
        await confirmLink(makeForm({ token_hash: "expiredhash", type }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=otp-failed");
    });

    it.each(["signup", "email"])("lets a failed %s link be sent again", async (type) => {
      mockVerifyOtp.mockResolvedValue({ error: { message: "Token has expired" } });
      await confirmLink(makeForm({ token_hash: "expiredhash", type })).catch(() => {});
      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=confirmation-expired");
    });

    it("keeps where the person was going, so the new link still takes them there", async () => {
      mockVerifyOtp.mockResolvedValue({ error: { message: "Token has expired" } });
      const form = makeForm({
        token_hash: "expiredhash",
        type: "signup",
        next: "/portal/team?a=1",
      });
      await confirmLink(form).catch(() => {});
      expect(mockRedirect).toHaveBeenCalledWith(
        "/error?reason=confirmation-expired&return-url=%2Fportal%2Fteam%3Fa%3D1",
      );
    });

    it("logs the verifyOtp error before redirecting", async () => {
      mockVerifyOtp.mockResolvedValue({ error: { message: "Invalid token" } });

      try {
        await confirmLink(makeForm({ token_hash: "badhash", type: "signup" }));
      } catch {}

      expect(mockLogError).toHaveBeenCalledWith(
        "auth/confirm",
        "Invalid token",
        expect.anything(),
        { alert: false },
      );
    });
  });

  describe("missing / invalid params", () => {
    it("never sends Supabase a token with a character that no token has", async () => {
      const form = makeForm({ token_hash: "ab\u0000", type: "recovery" });
      await expect(confirmLink(form)).rejects.toThrow("/error?reason=invalid-params");
      expect(mockVerifyOtp).not.toHaveBeenCalled();
    });

    it("redirects to /error?reason=invalid-params when token_hash is missing", async () => {
      try {
        await confirmLink(makeForm({ type: "signup" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("redirects to /error?reason=invalid-params when type is missing", async () => {
      try {
        await confirmLink(makeForm({ token_hash: "abc123hash" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("redirects to /error?reason=invalid-params when type is an unknown value", async () => {
      try {
        await confirmLink(makeForm({ token_hash: "abc123hash", type: "unknown_type" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("does not call verifyOtp when params are missing", async () => {
      try {
        await confirmLink(makeForm({}));
      } catch {}

      expect(mockVerifyOtp).not.toHaveBeenCalled();
    });
  });
});
