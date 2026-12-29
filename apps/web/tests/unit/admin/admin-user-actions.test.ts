// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthRetryableFetchError } from "@supabase/supabase-js";

const {
  mockRequireAdminAction,
  mockLogAudit,
  mockLogError,
  mockGenerateLink,
  mockUpdateUserById,
  mockGetUserById,
  mockProfileSelect,
  mockVersionSelect,
  mockResetPasswordForEmail,
  mockRpc,
} = vi.hoisted(() => ({
  mockRequireAdminAction: vi.fn(),
  mockLogAudit: vi.fn(),
  mockLogError: vi.fn(),
  mockGenerateLink: vi.fn(),
  mockUpdateUserById: vi.fn(),
  mockGetUserById: vi.fn(),
  mockProfileSelect: vi.fn(),
  mockVersionSelect: vi.fn(),
  mockResetPasswordForEmail: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAdminAction: mockRequireAdminAction,
}));

vi.mock("@/lib/logging", () => ({
  logAudit: mockLogAudit,
  logError: mockLogError,
}));

vi.mock("@/lib/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.test" },
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    rpc: mockRpc,
    auth: {
      resetPasswordForEmail: mockResetPasswordForEmail,
      admin: {
        generateLink: mockGenerateLink,
        updateUserById: mockUpdateUserById,
        getUserById: mockGetUserById,
      },
    },
    from: () => ({
      select: () => ({
        eq: (wantedColumn: string, wanted: string) => ({
          is: () => ({ maybeSingle: () => mockProfileSelect(wantedColumn, wanted) }),
          eq: (_column: string, value: string) => ({
            maybeSingle: () => mockVersionSelect(value),
          }),
        }),
      }),
    }),
  }),
}));

const ADMIN_ACTOR = "11111111-1111-4111-8111-111111111111";
const STANDARD_TARGET = "22222222-2222-4222-8222-222222222222";
const SUPABASE_SUBJECT = "44444444-4444-4444-8444-444444444444";
const ADMIN_TARGET = "33333333-3333-4333-8333-333333333333";

const LOADED_VERSION = "2026-12-22T10:00:00.123456+00:00";

const ADMIN_CTX = {
  user: { id: ADMIN_ACTOR },
  profile: { id: ADMIN_ACTOR, app_role: "admin", is_active: true },
  supabase: {},
};

const FORBIDDEN_CTX = {
  data: null,
  error: { code: "forbidden" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRpc.mockImplementation(async (name: string) =>
    name === "get_supabase_login_subject"
      ? { data: SUPABASE_SUBJECT, error: null }
      : { error: null },
  );
  mockRequireAdminAction.mockResolvedValue(ADMIN_CTX);
  mockLogAudit.mockResolvedValue(undefined);
  mockLogError.mockResolvedValue(undefined);
  mockVersionSelect.mockImplementation(async (version) => ({
    data: version === LOADED_VERSION ? { id: STANDARD_TARGET } : null,
    error: null,
  }));
  mockProfileSelect.mockResolvedValue({
    data: { id: STANDARD_TARGET, app_role: "standard", email: "old@example.test" },
    error: null,
  });
  mockGenerateLink.mockResolvedValue({
    data: {
      user: { id: SUPABASE_SUBJECT },
      properties: {
        action_link: "https://auth.example.test/verify?token=abc",
        hashed_token: "hash+abc",
      },
    },
    error: null,
  });
  mockUpdateUserById.mockResolvedValue({ data: { user: { id: SUPABASE_SUBJECT } }, error: null });
  mockGetUserById.mockResolvedValue({
    data: { user: { id: SUPABASE_SUBJECT, email: "old@example.test" } },
    error: null,
  });
  mockResetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
});

import {
  generateRecoveryLinkAction,
  changeUserEmailAction,
  sendPasswordResetEmailAction,
} from "@/lib/admin/server-actions";
import { upsertLegalPageAction } from "@/lib/legal/server-actions";
import { updateAppSettingAction } from "@/lib/settings/server-actions";

describe("generateRecoveryLinkAction", () => {
  describe("admin guard", () => {
    it("returns forbidden when caller is not admin (no audit, no Supabase call)", async () => {
      mockRequireAdminAction.mockResolvedValue(FORBIDDEN_CTX);

      const res = await generateRecoveryLinkAction({ userId: STANDARD_TARGET });

      expect(res.error?.code).toBe("forbidden");
      expect(mockGenerateLink).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("admin-on-admin guard", () => {
    it("blocks an admin from generating a reset link for another admin", async () => {
      mockProfileSelect.mockResolvedValue({
        data: { id: ADMIN_TARGET, app_role: "admin" },
        error: null,
      });

      const res = await generateRecoveryLinkAction({ userId: ADMIN_TARGET });

      expect(res.error?.code).toBe("cannot_modify_admin");
      expect(mockGenerateLink).not.toHaveBeenCalled();
      expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith({
        userId: ADMIN_ACTOR,
        action: "access.refused",
        entityType: "user",
        entityId: ADMIN_TARGET,
        afterData: {
          attempted_action: "admin-users.generate-recovery-link",
          reason: "cannot_modify_admin",
        },
      });
    });

    it("fails closed when target profile is missing (auth user with no profile row)", async () => {
      mockProfileSelect.mockResolvedValue({ data: null, error: null });

      const res = await generateRecoveryLinkAction({ userId: STANDARD_TARGET });

      expect(res.error?.code).toBe("not_found");
      expect(mockGenerateLink).not.toHaveBeenCalled();
      expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith({
        userId: ADMIN_ACTOR,
        action: "access.refused",
        entityType: "user",
        entityId: STANDARD_TARGET,
        afterData: {
          attempted_action: "admin-users.generate-recovery-link",
          reason: "target_not_found",
        },
      });
    });

    it("fails closed on a profile-lookup DB error (no silent privilege grant)", async () => {
      mockProfileSelect.mockResolvedValue({
        data: null,
        error: { message: "connection_refused" },
      });

      const res = await generateRecoveryLinkAction({ userId: STANDARD_TARGET });

      expect(res.error?.code).toBe("unexpected");
      expect(mockGenerateLink).not.toHaveBeenCalled();
    });
  });

  it("withholds the link when the email moved to someone else before Auth answered", async () => {
    mockGenerateLink.mockResolvedValue({
      data: { user: { id: ADMIN_TARGET }, properties: { hashed_token: "hash" } },
      error: null,
    });

    const res = await generateRecoveryLinkAction({ userId: STANDARD_TARGET });

    expect(res).toEqual({
      data: null,
      error: { code: "unexpected", reference: expect.any(String) },
    });
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  describe("happy path", () => {
    it("returns a /confirm link that opening does not spend, and writes the audit row with the server-resolved entityId", async () => {
      const res = await generateRecoveryLinkAction({ userId: STANDARD_TARGET });

      expect(res).toEqual({
        data: {
          actionLink: "https://example.test/confirm?token_hash=hash%2Babc&type=recovery",
          email: "old@example.test",
        },
        error: null,
      });
      expect(mockProfileSelect).toHaveBeenCalledWith("id", STANDARD_TARGET);
      expect(mockGenerateLink).toHaveBeenCalledWith({
        type: "recovery",
        email: "old@example.test",
      });
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: ADMIN_ACTOR,
          action: "user.password_reset_link_generated_by_admin",
          entityType: "user",
          entityId: STANDARD_TARGET,
        }),
      );
    });
  });

  describe("input validation", () => {
    it("rejects a malformed id without contacting Supabase", async () => {
      const res = await generateRecoveryLinkAction({ userId: "not-an-id" });

      expect(res.error?.code).toBe("invalid_input");
      expect(mockGenerateLink).not.toHaveBeenCalled();
    });
  });
});

describe("sendPasswordResetEmailAction", () => {
  describe("admin guard", () => {
    it("returns forbidden when caller is not admin (no email sent, no audit)", async () => {
      mockRequireAdminAction.mockResolvedValue(FORBIDDEN_CTX);

      const res = await sendPasswordResetEmailAction({ userId: STANDARD_TARGET });

      expect(res.error?.code).toBe("forbidden");
      expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("admin-on-admin guard", () => {
    it("blocks an admin from triggering a reset email for another admin", async () => {
      mockProfileSelect.mockResolvedValue({
        data: { id: ADMIN_TARGET, app_role: "admin" },
        error: null,
      });

      const res = await sendPasswordResetEmailAction({ userId: ADMIN_TARGET });

      expect(res.error?.code).toBe("cannot_modify_admin");
      expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
      expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith({
        userId: ADMIN_ACTOR,
        action: "access.refused",
        entityType: "user",
        entityId: ADMIN_TARGET,
        afterData: {
          attempted_action: "admin-users.send-password-reset",
          reason: "cannot_modify_admin",
        },
      });
    });

    it("fails closed when target profile is missing", async () => {
      mockProfileSelect.mockResolvedValue({ data: null, error: null });

      const res = await sendPasswordResetEmailAction({ userId: STANDARD_TARGET });

      expect(res.error?.code).toBe("not_found");
      expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
      expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith({
        userId: ADMIN_ACTOR,
        action: "access.refused",
        entityType: "user",
        entityId: STANDARD_TARGET,
        afterData: {
          attempted_action: "admin-users.send-password-reset",
          reason: "target_not_found",
        },
      });
    });
  });

  describe("happy path", () => {
    it("sends reset email and writes audit row with server-resolved entityId", async () => {
      const res = await sendPasswordResetEmailAction({ userId: STANDARD_TARGET });

      expect(res).toEqual({ data: { email: "old@example.test" }, error: null });
      expect(mockResetPasswordForEmail).toHaveBeenCalledExactlyOnceWith("old@example.test");
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: ADMIN_ACTOR,
          action: "user.password_reset_email_sent_by_admin",
          entityType: "user",
          entityId: STANDARD_TARGET,
        }),
      );
    });
  });

  describe("input validation", () => {
    it("rejects a malformed id without contacting Supabase", async () => {
      const res = await sendPasswordResetEmailAction({ userId: "not-an-id" });

      expect(res.error?.code).toBe("invalid_input");
      expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
    });
  });

  describe("error mapping", () => {
    it("says the email limit was reached, and skips the audit row", async () => {
      mockResetPasswordForEmail.mockResolvedValue({
        data: null,
        error: { message: "rate limit", code: "over_email_send_rate_limit" },
      });

      const res = await sendPasswordResetEmailAction({ userId: STANDARD_TARGET });

      expect(res.error?.code).toBe("email_rate_limited");
      expect(mockLogError).toHaveBeenCalledWith(
        "sendPasswordResetEmailAction",
        "rate limit",
        expect.objectContaining({ providerCode: "over_email_send_rate_limit" }),
        { alert: false },
      );
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });
});

describe("changeUserEmailAction", () => {
  it.each([null, "not-a-subject"])("stops before Auth for an invalid binding %j", async (data) => {
    mockRpc.mockResolvedValueOnce({ data, error: null });
    const result = await changeUserEmailAction({
      userId: STANDARD_TARGET,
      newEmail: "new@example.test",
      expectedUpdatedAt: LOADED_VERSION,
    });
    expect(result.error).toBeTruthy();
    if (data === null) expect(result.error?.code).toBe("not_found");
    else
      expect(mockLogError).toHaveBeenCalledWith(
        "findLogin",
        "invalid_login_subject",
        expect.anything(),
        expect.anything(),
      );
    expect(mockGetUserById).not.toHaveBeenCalled();
    expect(mockUpdateUserById).not.toHaveBeenCalled();
  });

  it("refuses a login that does not match the resolved subject", async () => {
    mockGetUserById.mockResolvedValueOnce({
      data: { user: { id: STANDARD_TARGET, email: "other@example.test" } },
      error: null,
    });
    const result = await changeUserEmailAction({
      userId: STANDARD_TARGET,
      newEmail: "new@example.test",
      expectedUpdatedAt: LOADED_VERSION,
    });
    expect(result.error).toBeTruthy();
    expect(mockUpdateUserById).not.toHaveBeenCalled();
  });

  describe("admin guard", () => {
    it("returns forbidden when caller is not admin", async () => {
      mockRequireAdminAction.mockResolvedValue(FORBIDDEN_CTX);

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error?.code).toBe("forbidden");
      expect(mockUpdateUserById).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("admin-on-admin guard", () => {
    it("blocks an admin from changing another admin's email", async () => {
      mockProfileSelect.mockResolvedValue({
        data: { id: ADMIN_TARGET, app_role: "admin" },
        error: null,
      });

      const res = await changeUserEmailAction({
        userId: ADMIN_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error?.code).toBe("cannot_modify_admin");
      expect(mockUpdateUserById).not.toHaveBeenCalled();
      expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith({
        userId: ADMIN_ACTOR,
        action: "access.refused",
        entityType: "user",
        entityId: ADMIN_TARGET,
        afterData: { attempted_action: "admin-users.change-email", reason: "cannot_modify_admin" },
      });
    });

    it("fails closed when target profile is missing", async () => {
      mockProfileSelect.mockResolvedValue({ data: null, error: null });

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error?.code).toBe("not_found");
      expect(mockUpdateUserById).not.toHaveBeenCalled();
      expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith({
        userId: ADMIN_ACTOR,
        action: "access.refused",
        entityType: "user",
        entityId: STANDARD_TARGET,
        afterData: { attempted_action: "admin-users.change-email", reason: "target_not_found" },
      });
    });
  });

  describe("version check", () => {
    const change = (expectedUpdatedAt: unknown) =>
      changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt,
      });

    it("changes nothing when another admin saved the user first", async () => {
      const res = await change("2026-12-22T09:00:00+00:00");
      expect(res).toEqual({ data: null, error: { code: "conflict" } });
      expect(mockUpdateUserById).not.toHaveBeenCalled();
      expect(mockRpc).not.toHaveBeenCalledWith("close_supabase_login_sessions", expect.anything());
    });

    it("changes nothing when the version cannot be read", async () => {
      mockVersionSelect.mockResolvedValue({ data: null, error: { message: "down" } });
      expect(await change(LOADED_VERSION)).toEqual({
        data: null,
        error: { code: "unexpected", reference: expect.any(String) },
      });
      expect(mockUpdateUserById).not.toHaveBeenCalled();
    });

    it("rejects a request without a version", async () => {
      expect(await change(undefined)).toEqual({ data: null, error: { code: "invalid_input" } });
    });
  });

  describe("happy path", () => {
    it("retries and alerts when the email changed but credential revocation failed", async () => {
      mockRpc.mockImplementation(async (name: string) =>
        name === "get_supabase_login_subject"
          ? { data: SUPABASE_SUBJECT, error: null }
          : { error: { message: "down", code: "XX000" } },
      );
      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(mockRpc).toHaveBeenCalledWith("close_supabase_login_sessions", {
        p_user_id: STANDARD_TARGET,
        p_expected_subject: SUPABASE_SUBJECT,
      });
      expect(mockLogError).toHaveBeenCalledWith(
        "changeUserEmailAction",
        expect.stringContaining("Credential revocation could not be verified"),
        { code: "XX000", userId: STANDARD_TARGET, expectedSubject: SUPABASE_SUBJECT },
        { alert: true },
      );
      expect(
        mockRpc.mock.calls.filter(([name]) => name === "close_supabase_login_sessions"),
      ).toHaveLength(2);
      expect(res).toEqual({ data: { oldAccessRemoved: false }, error: null });
    });

    it("calls updateUserById and writes the audit row with new_email", async () => {
      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res).toEqual({ data: { oldAccessRemoved: true }, error: null });
      expect(mockUpdateUserById).toHaveBeenCalledWith(SUPABASE_SUBJECT, {
        email: "new@example.test",
      });
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: ADMIN_ACTOR,
          action: "user.email_changed_by_admin",
          entityType: "user",
          entityId: STANDARD_TARGET,
          beforeData: { email: "old@example.test" },
          afterData: { email: "new@example.test" },
        }),
      );
    });
  });

  describe("the address that already signs the user in", () => {
    const changeTo = (newEmail: string, expectedUpdatedAt = LOADED_VERSION) =>
      changeUserEmailAction({ userId: STANDARD_TARGET, newEmail, expectedUpdatedAt });

    it.each(["old@example.test", "Old@Example.test"])(
      "is refused as %s, and the user keeps their password and sessions",
      async (newEmail) => {
        expect(await changeTo(newEmail)).toEqual({ data: null, error: { code: "email_exists" } });
        expect(mockUpdateUserById).not.toHaveBeenCalled();
        expect(mockRpc).not.toHaveBeenCalledWith(
          "close_supabase_login_sessions",
          expect.anything(),
        );
        expect(mockLogAudit).not.toHaveBeenCalled();
      },
    );

    it("is a conflict for a retry whose first answer was lost, so the new version is offered", async () => {
      const res = await changeTo("old@example.test", "2026-12-22T09:00:00+00:00");
      expect(res).toEqual({ data: null, error: { code: "conflict" } });
    });
  });

  it("refuses an address that is longer than an email can be", async () => {
    const res = await changeUserEmailAction({
      userId: STANDARD_TARGET,
      newEmail: `a@${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(60)}.${"e".repeat(60)}.${"f".repeat(20)}.test`,
      expectedUpdatedAt: LOADED_VERSION,
    });
    expect(res).toEqual({ data: null, error: { code: "invalid_input" } });
  });

  describe("error mapping", () => {
    it("maps email_exists to a stable client code", async () => {
      mockUpdateUserById.mockResolvedValue({
        data: null,
        error: { code: "email_exists", message: "Email already in use" },
      });

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "taken@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error?.code).toBe("email_exists");
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("reports an Auth outage with the provider's error", async () => {
      mockUpdateUserById.mockResolvedValue({
        data: null,
        error: new AuthRetryableFetchError("Error updating user", 500),
      });
      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "free@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });
      expect(res.error?.code).toBe("unavailable");
    });

    it("says the user is gone, not that a password is wrong, when Auth does not know the id", async () => {
      mockGetUserById.mockResolvedValue({
        data: null,
        error: { code: "user_not_found", message: "User not found" },
      });

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error?.code).toBe("not_found");
    });

    it("maps validation_failed to invalid_email", async () => {
      mockUpdateUserById.mockResolvedValue({
        data: null,
        error: { code: "validation_failed", message: "bad email" },
      });

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "weird@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error?.code).toBe("invalid_email");
    });

    it("logs an unknown SDK error under the reference it returns", async () => {
      mockUpdateUserById.mockResolvedValue({
        data: null,
        error: { code: "unexpected_thing", message: "boom" },
      });

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error).toEqual({ code: "unexpected", reference: expect.any(String) });
      expect(mockLogError).toHaveBeenCalledWith(
        "changeUserEmailAction",
        "boom",
        expect.objectContaining({ reference: res.error?.reference }),
        { alert: true },
      );
    });
  });
});

it.each([
  ["generateRecoveryLinkAction", generateRecoveryLinkAction, "admin-users.generate-recovery-link"],
  ["sendPasswordResetEmailAction", sendPasswordResetEmailAction, "admin-users.send-password-reset"],
  ["changeUserEmailAction", changeUserEmailAction, "admin-users.change-email"],
  ["upsertLegalPageAction", upsertLegalPageAction, "legal-pages.upsert"],
  ["updateAppSettingAction", updateAppSettingAction, "app-settings.update"],
])("%s checks the role before it reads the input", async (_name, action, attempted) => {
  mockRequireAdminAction.mockResolvedValue(FORBIDDEN_CTX);
  expect(await action({ email: "not-an-email" })).toEqual(FORBIDDEN_CTX);
  expect(mockRequireAdminAction).toHaveBeenCalledExactlyOnceWith(attempted);
});

it.each([
  ["generateRecoveryLinkAction", generateRecoveryLinkAction, "admin-users.generate-recovery-link"],
  ["sendPasswordResetEmailAction", sendPasswordResetEmailAction, "admin-users.send-password-reset"],
  ["changeUserEmailAction", changeUserEmailAction, "admin-users.change-email"],
])("%s refuses the admin's own account and records it", async (_name, action, attempted) => {
  mockProfileSelect.mockResolvedValue({
    data: { id: ADMIN_ACTOR, app_role: "admin", email: "self-admin@example.test" },
    error: null,
  });

  const res = await action({
    userId: ADMIN_ACTOR,
    newEmail: "self-new@example.test",
    expectedUpdatedAt: LOADED_VERSION,
  });

  expect(res).toEqual({ data: null, error: { code: "cannot_modify_self" } });
  expect(mockGenerateLink).not.toHaveBeenCalled();
  expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
  expect(mockUpdateUserById).not.toHaveBeenCalled();
  expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith({
    userId: ADMIN_ACTOR,
    action: "access.refused",
    entityType: "user",
    entityId: ADMIN_ACTOR,
    afterData: { attempted_action: attempted, reason: "cannot_modify_self" },
  });
});
