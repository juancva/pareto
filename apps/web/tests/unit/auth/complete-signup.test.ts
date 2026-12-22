import { describe, it, expect, vi, beforeEach } from "vitest";
import { type NextRequest } from "next/server";

const { mockRpc, mockLogError, mockTriggerWelcomeEmail, consentConfig } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockLogError: vi.fn(),
  mockTriggerWelcomeEmail: vi.fn(),
  consentConfig: { enabled: true, termsVersion: "1.0", privacyVersion: "2.0" },
}));

vi.mock("@/lib/logging", () => ({ logError: mockLogError }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com/" } }));
vi.mock("@/lib/auth/consent-config", () => ({ CONSENT_CONFIG: consentConfig }));
vi.mock("@repo/utils", () => ({ triggerWelcomeEmail: mockTriggerWelcomeEmail }));

import { completeSignup } from "@/lib/auth/complete-signup";

type Params = Parameters<typeof completeSignup>[0];

function run(query: string, session: { access_token: string } | null = { access_token: "jwt" }) {
  return completeSignup({
    request: {
      url: `https://forged-host.example/confirm?${query}`,
      headers: new Headers({ "user-agent": "vitest" }),
    } as unknown as NextRequest,
    supabase: { rpc: mockRpc } as unknown as Params["supabase"],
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

  it("records terms and privacy consent when consent=1", async () => {
    await run("consent=1");
    expect(mockRpc.mock.calls).toEqual([
      [
        "record_consent",
        expect.objectContaining({
          p_document_type: "terms_of_service",
          p_document_version: "1.0",
          p_user_agent: "vitest",
        }),
      ],
      [
        "record_consent",
        expect.objectContaining({ p_document_type: "privacy_policy", p_document_version: "2.0" }),
      ],
    ]);
  });

  it("skips consent when the consent feature is disabled", async () => {
    consentConfig.enabled = false;
    await run("consent=1");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("alerts on a consent failure and still sends the welcome email", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    await run("consent=1&welcome=1");
    expect(mockLogError).toHaveBeenCalledTimes(2);
    expect(mockLogError).toHaveBeenCalledWith(
      "auth/confirm",
      "Failed to record consent post-confirmation",
      { documentType: "terms_of_service", errorCode: "42501" },
      { alert: true },
    );
    expect(mockTriggerWelcomeEmail).toHaveBeenCalledOnce();
  });

  it("triggers the welcome email at the configured origin, never at the one the request claims", async () => {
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
