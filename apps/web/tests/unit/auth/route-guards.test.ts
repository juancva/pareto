import { describe, it, expect, vi, beforeEach } from "vitest";
import { redirect } from "next/navigation";

const { mockRpc, mockGetClaims } = vi.hoisted(() => ({
  mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  mockGetClaims: vi.fn().mockResolvedValue({ data: { claims: null }, error: null }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    rpc: mockRpc,
    auth: {
      getClaims: mockGetClaims,
    },
  }),
}));

vi.mock("@/lib/logging", () => ({
  logError: vi.fn(),
}));

import { logError } from "@/lib/logging";
import { requireActiveUser, requireRole } from "@/lib/auth/guards";
import AdminLayout from "@/app/(app)/admin/layout";

const mockRedirect = vi.mocked(redirect);

function makeRedirectThrow() {
  mockRedirect.mockImplementation((url) => {
    const error = new Error(String(url)) as Error & { digest?: string };
    error.digest = "NEXT_REDIRECT";
    throw error;
  });
}

const ACTIVE_PROFILE = {
  id: "user-123",
  organization_id: null,
  organization_name: null,
  email: "carlos.mendez@example.com",
  first_name: "Carlos",
  last_name: "Mendez",
  avatar_url: null,
  timezone: "America/Bogota",
  app_role: "standard" as const,
  is_active: true,
  deactivated_at: null,
  created_at: "2025-03-01T08:00:00Z",
  updated_at: "2025-03-01T08:00:00Z",
  org_role: "member" as const,
};

const ADMIN_PROFILE = {
  ...ACTIVE_PROFILE,
  id: "admin-456",
  email: "admin@example.com",
  app_role: "admin" as const,
};

const DEACTIVATED_PROFILE = {
  ...ACTIVE_PROFILE,
  is_active: false,
  deactivated_at: "2025-06-01T00:00:00Z",
};

describe("requireActiveUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns profile when user is active", async () => {
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    const result = await requireActiveUser();

    expect(result.profile).toMatchObject({ id: "user-123", is_active: true });
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("calls redirect('/login?reason=deactivated') when is_active is false", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: DEACTIVATED_PROFILE, error: null });

    try {
      await requireActiveUser();
    } catch {}

    expect(mockRedirect).toHaveBeenCalledWith("/login?reason=deactivated");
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
    ["a profile without its status", { data: { ...ACTIVE_PROFILE, is_active: null }, error: null }],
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

  it("calls redirect('/portal/dashboard') when role does not match (default redirectTo)", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    try {
      await requireRole("admin");
    } catch {}

    expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
  });

  it("calls redirect to custom path when options.redirectTo is provided", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    try {
      await requireRole("admin", { redirectTo: "/dashboard" });
    } catch {}

    expect(mockRedirect).toHaveBeenCalledWith("/dashboard");
  });

  it("calls redirect('/login?reason=deactivated') before role check when user is deactivated", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: DEACTIVATED_PROFILE, error: null });

    try {
      await requireRole("admin");
    } catch {}

    expect(mockRedirect).toHaveBeenCalledWith("/login?reason=deactivated");
  });

  it("admits an admin via the DB profile even when the JWT app_role claim is absent (claim is optimization only)", async () => {
    mockRpc.mockResolvedValueOnce({ data: ADMIN_PROFILE, error: null });

    const result = await requireRole("admin");

    expect(result.profile.app_role).toBe("admin");
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("bounces a non-admin via the DB profile even when the JWT app_role claim is absent/stale (server floor survives)", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    try {
      await requireRole("admin");
    } catch {}

    expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
  });
});

describe("AdminLayout", () => {
  it("turns a non-admin away by itself, without relying on the proxy", async () => {
    vi.clearAllMocks();
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    await expect(AdminLayout({ children: null })).rejects.toThrow("/portal/dashboard");
  });
});
