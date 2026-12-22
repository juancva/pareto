import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockLogError, mockRpc, mockReadLegalPage, published } = vi.hoisted(() => ({
  mockLogError: vi.fn(),
  mockRpc: vi.fn(),
  mockReadLegalPage: vi.fn(),
  published: new Map<string, number>(),
}));

vi.mock("@/lib/logging", () => ({ logError: mockLogError }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc: mockRpc }) }));
vi.mock("@/lib/legal/get-legal-page", () => ({
  getLegalPage: () => {
    throw new Error("a cached page cannot decide what was accepted");
  },
  readLegalPage: mockReadLegalPage,
}));

import { completeSignup } from "@/lib/auth/complete-signup";

type Params = Parameters<typeof completeSignup>[0];

const WELCOME_URL = "https://ref.supabase.co/functions/v1/send-welcome-email";
const SESSION = { access_token: "jwt", user: { id: "user-123" } };
const mockFetch = vi.fn<typeof fetch>();

const welcomeCalls = () => mockFetch.mock.calls.map(([url, init]) => ({ url: String(url), init }));

function answerWelcome(respond: () => Response) {
  mockFetch.mockImplementation(async () => respond());
}

function run(
  query: string,
  session: typeof SESSION | null = SESSION,
  source: Params["source"] = "auth/confirm",
) {
  const supabase = createClient("https://ref.supabase.co", "publishable-key", {
    accessToken: async () => "jwt",
    global: { fetch: mockFetch },
  });
  return completeSignup({
    flags: new URLSearchParams(query),
    requestHeaders: new Headers({
      host: "claimed.example",
      "user-agent": "vitest",
      "x-forwarded-for": "203.0.113.42",
    }),
    supabase: supabase as unknown as Params["supabase"],
    session: session as Params["session"],
    source,
  });
}

describe("completeSignup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mockFetch);
    published.set("terms", 3).set("privacy", 2);
    mockReadLegalPage.mockImplementation(async (slug: string) => {
      const version = published.get(slug);
      return version === undefined ? null : { slug, version };
    });
    mockRpc.mockResolvedValue({ data: null, error: null });
    answerWelcome(() => Response.json({ data: { sent: true }, error: null }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("does nothing on /callback without the signup flags", async () => {
    await run("next=/portal", SESSION, "auth/callback");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("records the versions the page showed, and sends no welcome email without its flag", async () => {
    await run("consent=3,2");
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockRpc.mock.calls).toEqual([
      [
        "record_consent",
        {
          p_user_id: "user-123",
          p_document_type: "terms_of_service",
          p_document_version: "3",
          p_ip_address: "203.0.113.42",
          p_user_agent: "vitest",
        },
      ],
      [
        "record_consent",
        expect.objectContaining({ p_document_type: "privacy_policy", p_document_version: "2" }),
      ],
    ]);
  });

  it("records nothing for a page left open while the terms changed, and raises an alert", async () => {
    published.set("terms", 4);
    await run("consent=3,2");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "auth/confirm",
      "The consent was not recorded",
      expect.anything(),
      { alert: true },
    );
  });

  it.each(["1", "9,8", "2,3", "3", "3,2,1"])(
    "records nothing and raises an alert for consent=%s",
    async (consent) => {
      await run(`consent=${consent}`);
      expect(mockRpc).not.toHaveBeenCalled();
      expect(mockLogError).toHaveBeenCalledWith(
        "auth/confirm",
        "The consent was not recorded",
        expect.anything(),
        { alert: true },
      );
    },
  );

  it("raises an alert when there is no session to attribute the consent to", async () => {
    await run("consent=3,2", null);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledWith(
      "auth/confirm",
      "The consent was not recorded",
      expect.anything(),
      { alert: true },
    );
  });

  it.each([
    ["welcome=1", "auth/callback"],
    ["welcome=1&consent=3,2", "auth/callback"],
    ["welcome=1", "auth/confirm"],
    ["next=/portal", "auth/confirm"],
  ] as const)(
    "records nothing for a new account that was shown no terms, and raises an alert (%s on %s)",
    async (query, source) => {
      await run(query, SESSION, source);
      expect(mockRpc).not.toHaveBeenCalled();
      expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
        source,
        "The consent was not recorded",
        expect.objectContaining({ versions: "none" }),
        { alert: true },
      );
    },
  );

  it("raises no alert on /callback for an account that is not new", async () => {
    await run("next=/portal", SESSION, "auth/callback");
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it.each(["auth/callback", "auth/confirm"] as const)(
    "raises no alert on %s when no terms are published",
    async (source) => {
      published.clear();
      await run("welcome=1", SESSION, source);
      expect(mockLogError).not.toHaveBeenCalled();
    },
  );

  it("records nothing when a page was unpublished after it was shown, and raises an alert", async () => {
    published.delete("privacy");
    await run("consent=3,2");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "auth/confirm",
      "The consent was not recorded",
      expect.objectContaining({ versions: "3,2" }),
      { alert: true },
    );
  });

  it("alerts on a consent failure and still sends the welcome email", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "refused" } });
    await run("consent=3,2&welcome=1");
    expect(mockLogError).toHaveBeenCalledTimes(2);
    expect(mockLogError).toHaveBeenCalledWith(
      "auth/confirm",
      "The consent was not recorded",
      { documentType: "terms_of_service", error: "refused" },
      { alert: true },
    );
    expect(welcomeCalls()).toHaveLength(1);
  });

  it("finishes the sign-up even when the consent write throws", async () => {
    mockRpc.mockImplementation(() => {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for service client");
    });
    await expect(run("consent=3,2&welcome=1")).resolves.toBeUndefined();
    expect(mockLogError).toHaveBeenCalledTimes(2);
    expect(welcomeCalls()).toHaveLength(1);
  });

  it("finishes the sign-up when the published versions cannot be read, and raises an alert", async () => {
    mockReadLegalPage.mockRejectedValue(new Error("database down"));
    await expect(run("consent=3,2&welcome=1")).resolves.toBeUndefined();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "auth/confirm",
      "The consent was not recorded",
      { error: "database down" },
      { alert: true },
    );
    expect(welcomeCalls()).toHaveLength(1);
  });

  it("sends the session of the user only to the welcome function, and names nobody", async () => {
    await run("welcome=1&consent=3,2");
    const [call, ...others] = welcomeCalls();
    expect(others).toEqual([]);
    expect(call?.url).toBe(WELCOME_URL);
    expect(new Headers(call?.init?.headers).get("authorization")).toBe("Bearer jwt");
    expect(call?.init?.body).toBeUndefined();
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("does not ask for the welcome email without a session", async () => {
    await run("welcome=1&consent=3,2", null);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("reports a refused welcome email without throwing", async () => {
    answerWelcome(() => Response.json({ data: null, error: {} }, { status: 502 }));
    await expect(run("welcome=1&consent=3,2")).resolves.toBeUndefined();
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "auth/confirm",
      "The welcome email was not sent",
      { error: "Edge Function returned a non-2xx status code" },
      { alert: true },
    );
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
    void run("welcome=1&consent=3,2").then(onDone);

    await vi.advanceTimersByTimeAsync(2_900);
    expect(onDone).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(onDone).toHaveBeenCalledOnce();
    expect(mockLogError).toHaveBeenCalledOnce();
  });
});
