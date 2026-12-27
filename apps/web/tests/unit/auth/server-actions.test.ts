// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockRpc,
  mockUserRpc,
  mockGetUser,
  mockSignOut,
  mockHeaders,
  mockLogError,
  mockReadLegalPage,
} = vi.hoisted(() => ({
  mockSignOut: vi.fn(),
  mockRpc: vi.fn(),
  mockUserRpc: vi.fn(),
  mockGetUser: vi.fn(),
  mockHeaders: vi.fn(),
  mockLogError: vi.fn(),
  mockReadLegalPage: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    rpc: mockUserRpc,
    auth: { getUser: mockGetUser, signOut: mockSignOut },
  }),
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc: mockRpc }) }));
vi.mock("@/lib/legal/get-legal-page", () => ({
  getLegalPage: vi.fn(),
  readLegalPage: mockReadLegalPage,
}));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

import { closeOtherSessions, recordConsent } from "@/lib/auth/server-actions";
import { AuthApiError } from "@supabase/supabase-js";
import { RAW_PROFILE } from "../../utils/raw-profile";

function makeHeaders(overrides: Record<string, string> = {}) {
  return {
    get: (key: string) => overrides[key.toLowerCase()] ?? null,
  };
}

describe("recordConsent", () => {
  const expectAlert = (context: unknown) =>
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "action.auth.record_consent",
      "The consent was not recorded",
      context,
      { alert: true },
    );

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-123" } },
      error: null,
    });
    mockHeaders.mockResolvedValue(
      makeHeaders({
        "x-forwarded-for": "203.0.113.42",
        "user-agent": "Mozilla/5.0 (test)",
      }),
    );
    mockRpc.mockResolvedValue({ error: null });
    mockReadLegalPage.mockImplementation(async (slug: string) => ({
      version: slug === "terms" ? 3 : 2,
    }));
    mockUserRpc.mockResolvedValue({ data: RAW_PROFILE, error: null });
  });

  it("records both documents as the trusted server, for the signed-in user", async () => {
    expect(await recordConsent("3,2")).toEqual({ data: null, error: null });

    const evidence = {
      p_user_id: "user-123",
      p_ip_address: "203.0.113.42",
      p_user_agent: "Mozilla/5.0 (test)",
    };
    expect(mockRpc.mock.calls).toEqual([
      [
        "record_consent",
        { ...evidence, p_document_type: "terms_of_service", p_document_version: "3" },
      ],
      [
        "record_consent",
        { ...evidence, p_document_type: "privacy_policy", p_document_version: "2" },
      ],
    ]);
  });

  it.each(["2,2", "3,1", "2,3", "3", "", null, { terms: 3 }])(
    "records nothing for %j, which is not what is published now",
    async (shownVersions) => {
      const result = await recordConsent(shownVersions);
      expect(result.error?.code).toBe("unexpected");
      expect(mockRpc).not.toHaveBeenCalled();
      expectAlert(expect.objectContaining({ hasSession: true }));
    },
  );

  it("records nothing while one of the pages is not published", async () => {
    mockReadLegalPage.mockImplementation(async (slug: string) =>
      slug === "terms" ? { version: 3 } : null,
    );
    expect((await recordConsent("3,2")).error?.code).toBe("unexpected");
    expect(mockRpc).not.toHaveBeenCalled();
    expectAlert(expect.objectContaining({ versions: "3,2" }));
  });

  it("stays quiet for a person who was asked for no terms while none are published", async () => {
    mockReadLegalPage.mockResolvedValue(null);
    expect(await recordConsent(null)).toEqual({ data: null, error: null });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("refuses a deactivated user", async () => {
    mockUserRpc.mockResolvedValue({ data: { ...RAW_PROFILE, is_active: false }, error: null });
    const result = await recordConsent("3,2");
    expect(result.error?.code).toBe("deactivated");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("passes undefined for ip_address when no IP headers are present", async () => {
    mockHeaders.mockResolvedValue(makeHeaders({}));

    await recordConsent("3,2");

    expect(mockRpc).toHaveBeenCalledWith(
      "record_consent",
      expect.objectContaining({ p_ip_address: undefined }),
    );
  });

  it("returns an error and raises an alert for each consent that the database refuses", async () => {
    mockRpc.mockResolvedValue({ error: { message: "RLS policy violation" } });

    const result = await recordConsent("3,2");

    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("unexpected");
    expect(mockLogError.mock.calls.map(([, , context]) => context)).toEqual([
      { documentType: "terms_of_service", error: "RLS policy violation" },
      { documentType: "privacy_policy", error: "RLS policy violation" },
    ]);
  });

  it("alerts a limited number of times for one visitor, and still for the others", async () => {
    mockHeaders.mockResolvedValue(makeHeaders({ "x-forwarded-for": "203.0.113.7" }));
    for (let sent = 0; sent < 30; sent += 1) await recordConsent("1,1");
    expect(mockLogError).toHaveBeenCalledTimes(20);

    mockHeaders.mockResolvedValue(makeHeaders({ "x-forwarded-for": "203.0.113.8" }));
    expect((await recordConsent("1,1")).error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalledTimes(21);
  });

  it("returns ActionError when an exception is thrown (network error, etc.)", async () => {
    mockRpc.mockRejectedValue(new Error("Network timeout"));

    const result = await recordConsent("3,2");

    expect(result.error).not.toBeNull();
    expect(result.error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalled();
  });

  it("truncates user-agent to 512 characters", async () => {
    const longUserAgent = "A".repeat(600);
    mockHeaders.mockResolvedValue(makeHeaders({ "user-agent": longUserAgent }));

    await recordConsent("3,2");

    expect(mockRpc).toHaveBeenCalledWith(
      "record_consent",
      expect.objectContaining({ p_user_agent: "A".repeat(512) }),
    );
  });
});

describe("closeOtherSessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-123" } }, error: null });
  });

  it("closes every session but this one", async () => {
    mockSignOut.mockResolvedValue({ error: null });
    expect(await closeOtherSessions()).toEqual({ data: null, error: null });
    expect(mockSignOut).toHaveBeenCalledExactlyOnceWith({ scope: "others" });
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("alerts when Supabase refuses to close them", async () => {
    mockSignOut.mockResolvedValue({
      error: new AuthApiError("raw", 429, "over_request_rate_limit"),
    });
    const { error } = await closeOtherSessions();
    expect(error).toEqual({ code: "unexpected", reference: expect.any(String) });
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "action.auth.close_other_sessions",
      "Other sessions stayed open after an email change: raw",
      expect.objectContaining({ reference: error?.reference }),
      { alert: true },
    );
  });
});
