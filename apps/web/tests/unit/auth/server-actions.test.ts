// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockUserRpc, mockGetUser, mockHeaders, mockLogError, mockReadLegalPage } =
  vi.hoisted(() => ({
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
    auth: { getUser: mockGetUser },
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

import { recordConsent } from "@/lib/auth/server-actions";
import { RAW_PROFILE } from "../../utils/raw-profile";

function makeHeaders(overrides: Record<string, string> = {}) {
  return {
    get: (key: string) => overrides[key.toLowerCase()] ?? null,
  };
}

describe("recordConsent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "auth-user-1" } },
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
    mockUserRpc.mockResolvedValue({ data: { ...RAW_PROFILE, id: "user-123" }, error: null });
  });

  it("records both documents as the trusted server, for the signed-in user", async () => {
    expect(await recordConsent("3,2")).toEqual({ data: null, error: null });

    const evidence = {
      p_user_id: "user-123",
      p_ip_address: "203.0.113.42",
      p_user_agent: "Mozilla/5.0 (test)",
    };
    expect(mockRpc.mock.calls).toEqual([
      ["record_consent", { ...evidence, p_slug: "terms", p_version: 3 }],
      ["record_consent", { ...evidence, p_slug: "privacy", p_version: 2 }],
    ]);
  });

  it("records nothing for versions that are not published now, and answers with an error", async () => {
    expect((await recordConsent("2,2")).error?.code).toBe("unexpected");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      "action.auth.record_consent",
      "The consent was not recorded",
      expect.objectContaining({ hasSession: true }),
      { alert: true },
    );
  });

  it("refuses a deactivated user", async () => {
    mockUserRpc.mockResolvedValue({ data: { ...RAW_PROFILE, is_active: false }, error: null });
    const result = await recordConsent("3,2");
    expect(result.error?.code).toBe("deactivated");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("alerts a limited number of times for one visitor, and still for the others", async () => {
    mockHeaders.mockResolvedValue(makeHeaders({ "x-forwarded-for": "203.0.113.7" }));
    for (let sent = 0; sent < 30; sent += 1) await recordConsent("1,1");
    expect(mockLogError).toHaveBeenCalledTimes(20);

    mockHeaders.mockResolvedValue(makeHeaders({ "x-forwarded-for": "203.0.113.8" }));
    expect((await recordConsent("1,1")).error?.code).toBe("unexpected");
    expect(mockLogError).toHaveBeenCalledTimes(21);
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
