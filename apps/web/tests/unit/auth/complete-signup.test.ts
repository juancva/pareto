import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockLogError, mockTriggerWelcomeEmail, consentConfig } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockLogError: vi.fn(),
  mockTriggerWelcomeEmail: vi.fn(),
  consentConfig: { enabled: true, termsVersion: "3.1", privacyVersion: "2.0" },
}));

vi.mock("@/lib/logging", () => ({ logError: mockLogError }));
vi.mock("@/lib/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com/", PREVIOUS_TERMS_VERSIONS: "3.0, 2.9" },
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc: mockRpc }) }));
vi.mock("@/lib/auth/consent-config", () => ({ CONSENT_CONFIG: consentConfig }));
vi.mock("@repo/utils", () => ({ triggerWelcomeEmail: mockTriggerWelcomeEmail }));

import { completeSignup } from "@/lib/auth/complete-signup";

type Params = Parameters<typeof completeSignup>[0];

const SESSION = { access_token: "jwt", user: { id: "user-123" } };

function run(query: string, session: typeof SESSION | null = SESSION) {
  return completeSignup({
    flags: new URLSearchParams(query),
    requestHeaders: new Headers({ "user-agent": "vitest", "x-forwarded-for": "203.0.113.42" }),
    supabase: {} as Params["supabase"],
    session: session as Params["session"],
    source: "auth/confirm",
  });
}

describe("completeSignup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    consentConfig.enabled = true;
    mockRpc.mockResolvedValue({ data: null, error: null });
    mockTriggerWelcomeEmail.mockResolvedValue({ ok: true });
  });

  it("does nothing without the signup flags", async () => {
    await run("next=/portal");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockTriggerWelcomeEmail).not.toHaveBeenCalled();
  });

  it("records the versions the link carries, for the user of the session", async () => {
    await run("consent=3.1,2.0");
    expect(mockRpc.mock.calls).toEqual([
      [
        "record_consent",
        {
          p_user_id: "user-123",
          p_document_type: "terms_of_service",
          p_document_version: "3.1",
          p_ip_address: "203.0.113.42",
          p_user_agent: "vitest",
        },
      ],
      [
        "record_consent",
        expect.objectContaining({ p_document_type: "privacy_policy", p_document_version: "2.0" }),
      ],
    ]);
  });

  it("keeps the version a person accepted before the terms changed", async () => {
    await run("consent=2.9,2.0");
    expect(mockRpc.mock.calls[0]?.[1]).toMatchObject({ p_document_version: "2.9" });
  });

  it.each(["1", "9.9,8.8", "2.0,3.1", "3.1", "3.1,2.0,1.0"])(
    "records nothing and raises an alert for consent=%s",
    async (consent) => {
      await run(`consent=${consent}`);
      expect(mockRpc).not.toHaveBeenCalled();
      expect(mockLogError).toHaveBeenCalledWith(
        "auth/confirm",
        "Failed to record consent post-confirmation",
        expect.anything(),
        { alert: true },
      );
    },
  );

  it("raises an alert when there is no session to attribute the consent to", async () => {
    await run("consent=3.1,2.0", null);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledWith(
      "auth/confirm",
      "Failed to record consent post-confirmation",
      expect.anything(),
      { alert: true },
    );
  });

  it("skips consent when the consent feature is disabled", async () => {
    consentConfig.enabled = false;
    await run("consent=3.1,2.0");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("alerts on a consent failure and still sends the welcome email", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "refused" } });
    await run("consent=3.1,2.0&welcome=1");
    expect(mockLogError).toHaveBeenCalledTimes(2);
    expect(mockLogError).toHaveBeenCalledWith(
      "auth/confirm",
      "Failed to record consent post-confirmation",
      { documentType: "terms_of_service", error: "refused" },
      { alert: true },
    );
    expect(mockTriggerWelcomeEmail).toHaveBeenCalledOnce();
  });

  it("finishes the sign-up even when the consent write throws", async () => {
    mockRpc.mockImplementation(() => {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for service client");
    });
    await expect(run("consent=3.1,2.0&welcome=1")).resolves.toBeUndefined();
    expect(mockLogError).toHaveBeenCalledTimes(2);
    expect(mockTriggerWelcomeEmail).toHaveBeenCalledOnce();
  });

  it("triggers the welcome email at the configured origin", async () => {
    await run("welcome=1");
    expect(mockTriggerWelcomeEmail).toHaveBeenCalledExactlyOnceWith(
      "jwt",
      "https://app.example.com",
    );
  });

  it("waits for the welcome request, which a redirect would otherwise cut off", async () => {
    let finishRequest!: (result: { ok: boolean }) => void;
    mockTriggerWelcomeEmail.mockReturnValue(
      new Promise((resolve) => {
        finishRequest = resolve;
      }),
    );
    const onDone = vi.fn();

    const signup = run("welcome=1").then(onDone);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onDone).not.toHaveBeenCalled();

    finishRequest({ ok: true });
    await signup;
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("does not trigger the welcome email without a session", async () => {
    await run("welcome=1", null);
    expect(mockTriggerWelcomeEmail).not.toHaveBeenCalled();
  });

  it("logs a not-ok welcome trigger without throwing", async () => {
    mockTriggerWelcomeEmail.mockResolvedValue({ ok: false });
    await expect(run("welcome=1")).resolves.toBeUndefined();
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "auth/confirm",
      "Welcome email trigger returned not-ok",
      {},
    );
  });
});
