import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockLogError, consentConfig } = vi.hoisted(() => ({
  mockLogError: vi.fn(),
  consentConfig: { enabled: true, termsVersion: "1.0", privacyVersion: "2.0" },
}));

vi.mock("@/lib/logging", () => ({ logError: mockLogError }));
vi.mock("@/lib/auth/consent-config", () => ({ CONSENT_CONFIG: consentConfig }));

import { completeSignup } from "@/lib/auth/complete-signup";

type Params = Parameters<typeof completeSignup>[0];

const WELCOME_URL = "https://ref.supabase.co/functions/v1/send-welcome-email";
const mockFetch = vi.fn<typeof fetch>();

const calls = () => mockFetch.mock.calls.map(([url, init]) => ({ url: String(url), init }));
const welcomeCalls = () => calls().filter(({ url }) => url === WELCOME_URL);
const consentCalls = () =>
  calls()
    .filter(({ url }) => url.endsWith("/rpc/record_consent"))
    .map(({ init }) => JSON.parse(String(init?.body)));

function answer({ consent, welcome }: { consent?: () => Response; welcome?: () => Response }) {
  mockFetch.mockImplementation(async (url) =>
    String(url) === WELCOME_URL
      ? (welcome?.() ?? Response.json({ data: { sent: true }, error: null }))
      : (consent?.() ?? Response.json(null)),
  );
}

function run(query: string, session: { access_token: string } | null = { access_token: "jwt" }) {
  const supabase = createClient("https://ref.supabase.co", "publishable-key", {
    accessToken: async () => "jwt",
    global: { fetch: mockFetch },
  });
  return completeSignup({
    flags: new URLSearchParams(query),
    requestHeaders: new Headers({ "user-agent": "vitest" }),
    supabase: supabase as unknown as Params["supabase"],
    session: session as Params["session"],
    source: "auth/confirm",
  });
}

describe("completeSignup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    consentConfig.enabled = true;
    answer({});
  });
  afterEach(() => vi.useRealTimers());

  it("does nothing without the signup flags", async () => {
    await run("next=/portal");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("records terms and privacy consent when consent=1", async () => {
    await run("consent=1");
    expect(consentCalls()).toEqual([
      expect.objectContaining({
        p_document_type: "terms_of_service",
        p_document_version: "1.0",
        p_user_agent: "vitest",
      }),
      expect.objectContaining({ p_document_type: "privacy_policy", p_document_version: "2.0" }),
    ]);
  });

  it("skips consent when the consent feature is disabled", async () => {
    consentConfig.enabled = false;
    await run("consent=1");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("alerts on a consent failure and still sends the welcome email", async () => {
    answer({ consent: () => Response.json({ code: "42501" }, { status: 403 }) });
    await run("consent=1&welcome=1");
    expect(mockLogError).toHaveBeenCalledTimes(2);
    expect(mockLogError).toHaveBeenCalledWith(
      "auth/confirm",
      "Failed to record consent post-confirmation",
      { documentType: "terms_of_service", errorCode: "42501" },
      { alert: true },
    );
    expect(welcomeCalls()).toHaveLength(1);
  });

  it("asks for the welcome email with the session of the user and names nobody", async () => {
    await run("welcome=1");
    const [call, ...others] = welcomeCalls();
    expect(others).toEqual([]);
    expect(new Headers(call?.init?.headers).get("authorization")).toBe("Bearer jwt");
    expect(call?.init?.body).toBeUndefined();
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("does not ask for the welcome email without a session", async () => {
    await run("welcome=1", null);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("reports a refused welcome email without throwing", async () => {
    answer({ welcome: () => Response.json({ data: null, error: {} }, { status: 502 }) });
    await expect(run("welcome=1")).resolves.toBeUndefined();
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
    void run("welcome=1").then(onDone);

    await vi.advanceTimersByTimeAsync(2_900);
    expect(onDone).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(onDone).toHaveBeenCalledOnce();
    expect(mockLogError).toHaveBeenCalledOnce();
  });
});
