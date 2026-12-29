// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

const { mockRpc, mockGetClaims, request } = vi.hoisted(() => ({
  request: { page: "" },
  mockGetClaims: vi.fn().mockResolvedValue({ data: { claims: {} }, error: null }),
  mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: mockRpc, auth: { getClaims: mockGetClaims } }),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-requested-page": request.page }),
}));

vi.mock("@/lib/logging", () => ({
  logError: vi.fn(),
}));

import { logError } from "@/lib/logging";
import { requireActiveUser, requireRole } from "@/lib/auth/guards";
import AdminLayout from "@/app/(app)/admin/layout";
import { RAW_PROFILE } from "../../utils/raw-profile";

const mockRedirect = vi.mocked(redirect);

function makeRedirectThrow() {
  mockRedirect.mockImplementation((url) => {
    const error = new Error(String(url)) as Error & { digest?: string };
    error.digest = "NEXT_REDIRECT";
    throw error;
  });
}

const ADMIN_PROFILE = {
  ...RAW_PROFILE,
  id: "admin-456",
  email: "admin@example.test",
  app_role: "admin" as const,
};

const DEACTIVATED_PROFILE = { ...RAW_PROFILE, is_active: false };

describe("requireActiveUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    request.page = "";
  });

  it("returns profile when user is active", async () => {
    mockRpc.mockResolvedValueOnce({ data: RAW_PROFILE, error: null });

    const result = await requireActiveUser();

    expect(result.profile).toMatchObject({ id: "user-123", is_active: true });
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("calls redirect('/login?reason=deactivated') when is_active is false", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: DEACTIVATED_PROFILE, error: null });

    await expect(requireActiveUser()).rejects.toThrow("/login?reason=deactivated");
  });

  it.each([
    ["a session the database rejects", { code: "28000", message: "Not authenticated" }],
    ["an expired token", { code: "PGRST301", message: "JWT expired" }],
    ["an account that no longer exists", { code: "P0002", message: "Profile not found" }],
  ])("asks for a new login on %s", async (_what, error) => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: null, error });

    await expect(requireActiveUser()).rejects.toThrow("/login?reason=session-ended");
  });

  const REFUSED = { data: null, error: { code: "42501", message: "permission denied" } };

  it("sends a visitor without a session to the login, and logs no error", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce(REFUSED);
    mockGetClaims.mockResolvedValueOnce({ data: null, error: null });

    const refusal = await requireActiveUser().catch((error: unknown) => error);

    expect((refusal as Error).message).toBe("/login");
    expect(logError).not.toHaveBeenCalled();
  });

  it("brings that visitor back to the page they asked for", async () => {
    request.page = "/invitation?token=c0de";
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce(REFUSED);
    mockGetClaims.mockResolvedValueOnce({ data: null, error: null });

    await expect(requireActiveUser()).rejects.toThrow(
      "/login?return-url=%2Finvitation%3Ftoken%3Dc0de",
    );
  });

  it("refuses the page as unavailable when nobody can tell whether there is a session", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce(REFUSED);
    mockGetClaims.mockResolvedValueOnce({
      data: null,
      error: new AuthRetryableFetchError("", 503),
    });

    await expect(requireActiveUser()).rejects.toMatchObject({ code: "unavailable" });
    expect(logError).toHaveBeenCalledOnce();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("refuses the page, not as a login, when the database refuses a session that exists", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce(REFUSED);

    await expect(requireActiveUser()).rejects.toMatchObject({ code: "forbidden" });
    expect(logError).toHaveBeenCalledOnce();
  });

  it("brings the person back to the page they asked for after that login", async () => {
    request.page = "/invitation?token=c0de";
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: "28000", message: "x" } });

    await expect(requireActiveUser()).rejects.toThrow(
      "/login?reason=session-ended&return-url=%2Finvitation%3Ftoken%3Dc0de",
    );
  });

  it("brings an admin back to the admin page, and nobody to another site", async () => {
    makeRedirectThrow();
    const ended = { data: null, error: { code: "28000", message: "x" } };
    mockRpc.mockResolvedValueOnce(ended).mockResolvedValueOnce(ended);

    request.page = "/admin/users?page=3";
    await expect(requireRole("admin")).rejects.toThrow(
      "/login?reason=session-ended&return-url=%2Fadmin%2Fusers%3Fpage%3D3",
    );
    request.page = "//evil.example";
    await expect(requireRole("admin")).rejects.toThrow(/^\/login\?reason=session-ended$/);
  });

  it.each([
    ["a database that is down", { data: null, error: { code: "PGRST002", message: "raw" } }],
    ["a lost connection", { data: null, error: { code: "", message: "raw" } }],
  ])("refuses the page as unavailable, not as a login, on %s", async (_what, answer) => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce(answer);

    await expect(requireActiveUser()).rejects.toMatchObject({
      code: "unavailable",
      digest: "unavailable",
    });
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it.each([
    ["no answer", { data: null, error: null }],
    ["a profile without its status", { data: { ...RAW_PROFILE, is_active: null }, error: null }],
    ["a crash", new Error("raw")],
  ])("refuses the page under the reference of the log on %s", async (_what, answer) => {
    makeRedirectThrow();
    if (answer instanceof Error) mockRpc.mockRejectedValueOnce(answer);
    else mockRpc.mockResolvedValueOnce(answer);

    const refusal = await requireActiveUser().catch((error: unknown) => error);

    expect(refusal).toMatchObject({ code: "unexpected" });
    const { digest } = refusal as { digest: string };
    expect(logError).toHaveBeenCalledWith(
      "auth/guards",
      expect.any(String),
      expect.objectContaining({ reference: digest }),
      { alert: true },
    );
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});

describe("requireRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns profile when role matches required role", async () => {
    mockRpc.mockResolvedValueOnce({ data: ADMIN_PROFILE, error: null });

    const result = await requireRole("admin");

    expect(result.profile.app_role).toBe("admin");
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("calls redirect('/portal') when role does not match", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: RAW_PROFILE, error: null });

    await expect(requireRole("admin")).rejects.toThrow("/portal");
  });

  it("calls redirect('/login?reason=deactivated') before role check when user is deactivated", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: DEACTIVATED_PROFILE, error: null });

    await expect(requireRole("admin")).rejects.toThrow("/login?reason=deactivated");
  });
});

describe("AdminLayout", () => {
  it("turns a non-admin away by itself, without relying on the proxy", async () => {
    vi.clearAllMocks();
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: RAW_PROFILE, error: null });

    await expect(AdminLayout({ children: null })).rejects.toThrow("/portal");
  });
});
