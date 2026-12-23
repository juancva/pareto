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
  mockEmailOwnerSelect,
  mockResetPasswordForEmail,
  mockRpc,
  mockGetClaims,
} = vi.hoisted(() => ({
  mockRequireAdminAction: vi.fn(),
  mockLogAudit: vi.fn(),
  mockLogError: vi.fn(),
  mockGenerateLink: vi.fn(),
  mockUpdateUserById: vi.fn(),
  mockGetUserById: vi.fn(),
  mockProfileSelect: vi.fn(),
  mockVersionSelect: vi.fn(),
  mockEmailOwnerSelect: vi.fn(),
  mockResetPasswordForEmail: vi.fn(),
  mockRpc: vi.fn(),
  mockGetClaims: vi.fn(),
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
          maybeSingle: () => mockProfileSelect(wantedColumn, wanted),
          eq: (_column: string, value: string) => ({
            maybeSingle: () => mockVersionSelect(value),
          }),
          neq: (_column: string, userId: string) => ({
            maybeSingle: () => mockEmailOwnerSelect(wanted, userId),
          }),
        }),
      }),
    }),
  }),
}));

const ADMIN_ACTOR = "11111111-1111-4111-8111-111111111111";
const STANDARD_TARGET = "22222222-2222-4222-8222-222222222222";
const ADMIN_TARGET = "33333333-3333-4333-8333-333333333333";

const LOADED_VERSION = "2026-12-22T10:00:00.123456+00:00";
const ADMIN_SESSION = "44444444-4444-4444-8444-444444444444";

const ADMIN_CTX = {
  user: { id: ADMIN_ACTOR },
  profile: { id: ADMIN_ACTOR, app_role: "admin", is_active: true },
  supabase: {
    auth: {
      getClaims: mockGetClaims,
    },
  },
};

const FORBIDDEN_CTX = {
  data: null,
  error: { code: "forbidden" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRpc.mockResolvedValue({ error: null });
  mockGetClaims.mockResolvedValue({ data: { claims: { session_id: ADMIN_SESSION } }, error: null });
  mockRequireAdminAction.mockResolvedValue(ADMIN_CTX);
  mockLogAudit.mockResolvedValue(undefined);
  mockLogError.mockResolvedValue(undefined);
  mockVersionSelect.mockImplementation(async (version) => ({
    data: version === LOADED_VERSION ? { id: STANDARD_TARGET } : null,
    error: null,
  }));
  mockProfileSelect.mockResolvedValue({
    data: { id: STANDARD_TARGET, app_role: "standard", email: "current@example.com" },
    error: null,
  });
  mockGenerateLink.mockResolvedValue({
    data: {
      user: { id: STANDARD_TARGET },
      properties: {
        action_link: "https://auth.example.test/verify?token=abc",
        hashed_token: "hash+abc",
      },
    },
    error: null,
  });
  mockUpdateUserById.mockResolvedValue({ data: { user: { id: STANDARD_TARGET } }, error: null });
  mockGetUserById.mockResolvedValue({
    data: { user: { id: STANDARD_TARGET, email: "old@example.com" } },
    error: null,
  });
  mockResetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
});

import {
  generateRecoveryLinkAction,
  changeUserEmailAction,
  sendPasswordResetEmailAction,
} from "@/lib/admin/server-actions";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";
import { upsertAppSettingAction } from "@/lib/actions/app-settings";
import { updateNotificationFlagAction } from "@/lib/actions/notification-flags";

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

  describe("admin-on-admin guard (P0 security)", () => {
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

    it("allows admin to reset their own password (self === server-resolved target)", async () => {
      mockProfileSelect.mockResolvedValue({
        data: { id: ADMIN_ACTOR, app_role: "admin", email: "self-admin@example.com" },
        error: null,
      });

      mockGenerateLink.mockResolvedValue({
        data: { user: { id: ADMIN_ACTOR }, properties: { hashed_token: "hash" } },
        error: null,
      });

      const res = await generateRecoveryLinkAction({ userId: ADMIN_ACTOR });

      expect(res.error).toBeNull();
      expect(mockGenerateLink).toHaveBeenCalledOnce();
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

  it("still refuses when the refusal cannot be recorded", async () => {
    mockProfileSelect.mockResolvedValue({
      data: { id: ADMIN_TARGET, app_role: "admin" },
      error: null,
    });
    mockLogAudit.mockRejectedValue(new Error("log table is down"));

    const res = await generateRecoveryLinkAction({ userId: ADMIN_TARGET });

    expect(res.error?.code).toBe("cannot_modify_admin");
    expect(mockGenerateLink).not.toHaveBeenCalled();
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
        data: { actionLink: "https://example.test/confirm?token_hash=hash%2Babc&type=recovery" },
        error: null,
      });
      expect(mockProfileSelect).toHaveBeenCalledWith("id", STANDARD_TARGET);
      expect(mockGenerateLink).toHaveBeenCalledWith({
        type: "recovery",
        email: "current@example.com",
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

  describe("admin-on-admin guard (P0 security)", () => {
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

      expect(res).toEqual({ data: { email: "current@example.com" }, error: null });
      expect(mockResetPasswordForEmail).toHaveBeenCalledWith("current@example.com", {
        redirectTo: "https://example.test/update-password",
      });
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
  describe("admin guard", () => {
    it("returns forbidden when caller is not admin", async () => {
      mockRequireAdminAction.mockResolvedValue(FORBIDDEN_CTX);

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.com",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error?.code).toBe("forbidden");
      expect(mockUpdateUserById).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });
  });

  describe("admin-on-admin guard (P0 security)", () => {
    it("blocks an admin from changing another admin's email", async () => {
      mockProfileSelect.mockResolvedValue({
        data: { id: ADMIN_TARGET, app_role: "admin" },
        error: null,
      });

      const res = await changeUserEmailAction({
        userId: ADMIN_TARGET,
        newEmail: "new@example.com",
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

    it("allows admin to change their own email", async () => {
      mockProfileSelect.mockResolvedValue({
        data: { id: ADMIN_ACTOR, app_role: "admin" },
        error: null,
      });

      const res = await changeUserEmailAction({
        userId: ADMIN_ACTOR,
        newEmail: "self-new@example.com",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res).toEqual({ data: { ok: true }, error: null });
      expect(mockUpdateUserById).toHaveBeenCalledWith(ADMIN_ACTOR, {
        email: "self-new@example.com",
      });
    });

    it("fails closed when target profile is missing", async () => {
      mockProfileSelect.mockResolvedValue({ data: null, error: null });

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.com",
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
        newEmail: "new@example.com",
        expectedUpdatedAt,
      });

    it("changes nothing when another admin saved the user first", async () => {
      const res = await change("2026-12-22T09:00:00+00:00");
      expect(res).toEqual({ data: null, error: { code: "conflict" } });
      expect(mockUpdateUserById).not.toHaveBeenCalled();
      expect(mockRpc).not.toHaveBeenCalled();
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
    it("closes the user's sessions, and alerts without failing when it cannot", async () => {
      mockRpc.mockResolvedValue({ error: { message: "down", code: "XX000" } });
      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.com",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(mockRpc).toHaveBeenCalledWith("close_user_sessions", { p_user_id: STANDARD_TARGET });
      expect(mockLogError).toHaveBeenCalledWith(
        "changeUserEmailAction",
        expect.stringContaining("Sessions stayed open"),
        { code: "XX000" },
        { alert: true },
      );
      expect(res).toEqual({ data: { ok: true }, error: null });
    });

    it("closes only the other sessions when the admin changes their own email", async () => {
      mockProfileSelect.mockResolvedValue({
        data: { id: ADMIN_ACTOR, app_role: "admin" },
        error: null,
      });
      await changeUserEmailAction({
        userId: ADMIN_ACTOR,
        newEmail: "self-new@example.com",
        expectedUpdatedAt: LOADED_VERSION,
      });
      expect(mockRpc).toHaveBeenCalledExactlyOnceWith("close_user_sessions", {
        p_user_id: ADMIN_ACTOR,
        p_kept_session_id: ADMIN_SESSION,
      });
    });

    it("leaves the admin's own email alone when the session to keep is unknown", async () => {
      mockProfileSelect.mockResolvedValue({
        data: { id: ADMIN_ACTOR, app_role: "admin" },
        error: null,
      });
      mockGetClaims.mockResolvedValue({ data: null, error: new Error("keys unavailable") });
      const res = await changeUserEmailAction({
        userId: ADMIN_ACTOR,
        newEmail: "self-new@example.com",
        expectedUpdatedAt: LOADED_VERSION,
      });
      expect(res.error?.code).toBe("unexpected");
      expect(mockUpdateUserById).not.toHaveBeenCalled();
    });

    it("calls updateUserById and writes the audit row with new_email", async () => {
      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.com",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res).toEqual({ data: { ok: true }, error: null });
      expect(mockUpdateUserById).toHaveBeenCalledWith(STANDARD_TARGET, {
        email: "new@example.com",
      });
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: ADMIN_ACTOR,
          action: "user.email_changed_by_admin",
          entityType: "user",
          entityId: STANDARD_TARGET,
          beforeData: { email: "old@example.com" },
          afterData: { email: "new@example.com" },
        }),
      );
    });
  });

  describe("error mapping", () => {
    it("maps email_exists to a stable client code", async () => {
      mockUpdateUserById.mockResolvedValue({
        data: null,
        error: { code: "email_exists", message: "Email already in use" },
      });

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "taken@example.com",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res.error?.code).toBe("email_exists");
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    describe("when Auth answers 500, as it does for a duplicate key", () => {
      const changeTo = (newEmail: string) =>
        changeUserEmailAction({
          userId: STANDARD_TARGET,
          newEmail,
          expectedUpdatedAt: LOADED_VERSION,
        });

      beforeEach(() => {
        mockUpdateUserById.mockResolvedValue({
          data: null,
          error: new AuthRetryableFetchError("Error updating user", 500),
        });
      });

      it("says the email is in use when another user has it", async () => {
        mockEmailOwnerSelect.mockResolvedValue({ data: { id: ADMIN_TARGET }, error: null });
        const res = await changeTo("Taken@Example.com");

        expect(res).toEqual({ data: null, error: { code: "email_exists" } });
        expect(mockEmailOwnerSelect).toHaveBeenCalledWith("taken@example.com", STANDARD_TARGET);
        expect(mockLogAudit).not.toHaveBeenCalled();
      });

      it.each([
        ["nobody has the email", { data: null, error: null }],
        ["the owner cannot be read", { data: null, error: { message: "down" } }],
      ])("still says the service failed when %s", async (_what, owner) => {
        mockEmailOwnerSelect.mockResolvedValue(owner);
        expect((await changeTo("free@example.com")).error?.code).toBe("unavailable");
      });
    });

    it("says the user is gone, not that a password is wrong, when Auth does not know the id", async () => {
      mockGetUserById.mockResolvedValue({
        data: null,
        error: { code: "user_not_found", message: "User not found" },
      });

      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.com",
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
        newEmail: "weird@example.com",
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
        newEmail: "new@example.com",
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
  ["upsertAppSettingAction", upsertAppSettingAction, "app-settings.upsert"],
  ["updateNotificationFlagAction", updateNotificationFlagAction, "notification-flags.update"],
])("%s checks the role before it reads the input", async (_name, action, attempted) => {
  mockRequireAdminAction.mockResolvedValue(FORBIDDEN_CTX);
  expect(await action({ email: "not-an-email" })).toEqual(FORBIDDEN_CTX);
  expect(mockRequireAdminAction).toHaveBeenCalledExactlyOnceWith(attempted);
});
