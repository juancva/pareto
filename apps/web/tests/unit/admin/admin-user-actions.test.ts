// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockRequireAdminAction,
  mockLogAudit,
  mockRequireAudit,
  mockLogError,
  mockGenerateLink,
  mockUpdateUserById,
  mockResetPasswordForEmail,
  mockRpc,
} = vi.hoisted(() => ({
  mockRequireAdminAction: vi.fn(),
  mockLogAudit: vi.fn(),
  mockRequireAudit: vi.fn(),
  mockLogError: vi.fn(),
  mockGenerateLink: vi.fn(),
  mockUpdateUserById: vi.fn(),
  mockResetPasswordForEmail: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAdminAction: mockRequireAdminAction,
}));

vi.mock("@/lib/logging", () => ({
  logAudit: mockLogAudit,
  requireAudit: mockRequireAudit,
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
      },
    },
  }),
}));

const ADMIN_ACTOR = "11111111-1111-4111-8111-111111111111";
const STANDARD_TARGET = "22222222-2222-4222-8222-222222222222";
const SUPABASE_SUBJECT = "44444444-4444-4444-8444-444444444444";
const ADMIN_TARGET = "33333333-3333-4333-8333-333333333333";

const LOGIN = { subject: SUPABASE_SUBJECT, email: "old@example.test" };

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

const refusedWith = (code: string) => ({ data: null, error: { code, message: "refused" } });

const loginOf = ({ p_expected_updated_at }: { p_expected_updated_at?: string }) =>
  p_expected_updated_at === undefined || p_expected_updated_at === LOADED_VERSION
    ? { data: [LOGIN], error: null }
    : refusedWith("40001");

beforeEach(() => {
  vi.clearAllMocks();
  mockRpc.mockImplementation(async (name: string, args) =>
    name === "get_supabase_login_subject" ? loginOf(args) : { error: null },
  );
  mockRequireAdminAction.mockResolvedValue(ADMIN_CTX);
  mockLogAudit.mockResolvedValue(undefined);
  mockRequireAudit.mockResolvedValue(undefined);
  mockLogError.mockResolvedValue(undefined);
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
  describe("admin-on-admin guard", () => {
    it("makes no link when the database cannot say if the admin may", async () => {
      mockRpc.mockResolvedValue({ data: null, error: { message: "connection_refused" } });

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
    expect(mockRequireAudit).not.toHaveBeenCalled();
  });

  it("withholds the link when its audit row cannot be written", async () => {
    mockRequireAudit.mockRejectedValue(new Error("down"));

    expect(await generateRecoveryLinkAction({ userId: STANDARD_TARGET })).toEqual({
      data: null,
      error: { code: "unexpected", reference: expect.any(String) },
    });
  });

  it("withholds the link when the person became an App Admin while it was made", async () => {
    mockGenerateLink.mockImplementation(async () => {
      mockRpc.mockResolvedValue(refusedWith("ACC02"));
      return {
        data: { user: { id: SUPABASE_SUBJECT }, properties: { hashed_token: "hash" } },
        error: null,
      };
    });

    const res = await generateRecoveryLinkAction({ userId: STANDARD_TARGET });

    expect(res.data).toBeNull();
    expect(res.error?.code).toBe("cannot_modify_admin");
    expect(mockRequireAudit).not.toHaveBeenCalled();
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
      expect(mockRpc).toHaveBeenCalledWith("get_supabase_login_subject", {
        p_actor_id: ADMIN_ACTOR,
        p_user_id: STANDARD_TARGET,
      });
      expect(mockGenerateLink).toHaveBeenCalledWith({
        type: "recovery",
        email: "old@example.test",
      });
      expect(mockRequireAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: ADMIN_ACTOR,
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
  describe("happy path", () => {
    it("sends reset email and writes audit row with server-resolved entityId", async () => {
      const res = await sendPasswordResetEmailAction({ userId: STANDARD_TARGET });

      expect(res).toEqual({ data: { email: "old@example.test" }, error: null });
      expect(mockResetPasswordForEmail).toHaveBeenCalledExactlyOnceWith("old@example.test");
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: ADMIN_ACTOR,
          action: "user.password_reset_email_sent_by_admin",
          entityType: "user",
          entityId: STANDARD_TARGET,
        }),
      );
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
  it.each([
    ["not_found", []],
    ["unexpected", [{ ...LOGIN, subject: "not-a-subject" }]],
    ["unexpected", [{ ...LOGIN, email: null }]],
  ])("answers %s and stops before Auth for the logins %j", async (code, data) => {
    mockRpc.mockResolvedValueOnce({ data, error: null });
    const result = await changeUserEmailAction({
      userId: STANDARD_TARGET,
      newEmail: "new@example.test",
      expectedUpdatedAt: LOADED_VERSION,
    });
    expect(result.error?.code).toBe(code);
    expect(mockUpdateUserById).not.toHaveBeenCalled();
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
      mockRpc.mockResolvedValue({ data: null, error: { message: "down" } });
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
          ? { data: [LOGIN], error: null }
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
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "user.email_changed_by_admin",
          afterData: { changed_fields: ["email"], old_access_removed: false },
        }),
      );
    });

    it("leaves the email alone when the request cannot be recorded", async () => {
      mockRequireAudit.mockRejectedValue(new Error("down"));
      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });
      expect(res.error?.code).toBe("unexpected");
      expect(mockUpdateUserById).not.toHaveBeenCalled();
    });

    it("calls updateUserById and writes the audit row without the addresses", async () => {
      const res = await changeUserEmailAction({
        userId: STANDARD_TARGET,
        newEmail: "new@example.test",
        expectedUpdatedAt: LOADED_VERSION,
      });

      expect(res).toEqual({ data: { oldAccessRemoved: true }, error: null });
      expect(mockUpdateUserById).toHaveBeenCalledWith(SUPABASE_SUBJECT, {
        email: "new@example.test",
      });
      expect(mockLogAudit).toHaveBeenCalledWith({
        actorId: ADMIN_ACTOR,
        action: "user.email_changed_by_admin",
        entityType: "user",
        entityId: STANDARD_TARGET,
        afterData: { changed_fields: ["email"], old_access_removed: true },
      });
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
        expect(mockRequireAudit).not.toHaveBeenCalled();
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
      expect(mockRequireAudit).toHaveBeenCalledExactlyOnceWith({
        actorId: ADMIN_ACTOR,
        action: "user.email_change_requested_by_admin",
        entityType: "user",
        entityId: STANDARD_TARGET,
      });
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it("says the user is gone, not that a password is wrong, when Auth does not know the id", async () => {
      mockUpdateUserById.mockResolvedValue({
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

describe.each([
  ["generateRecoveryLinkAction", generateRecoveryLinkAction, "admin-users.generate-recovery-link"],
  ["sendPasswordResetEmailAction", sendPasswordResetEmailAction, "admin-users.send-password-reset"],
  ["changeUserEmailAction", changeUserEmailAction, "admin-users.change-email"],
])("%s changes nothing and records the refusal", (_name, action, attempted) => {
  it.each([
    ["the admin's own account", ADMIN_ACTOR, "ACC01", ["cannot_modify_self", "cannot_modify_self"]],
    ["another admin", ADMIN_TARGET, "ACC02", ["cannot_modify_admin", "cannot_modify_admin"]],
    ["a user without a profile", STANDARD_TARGET, "P0002", ["not_found", "target_not_found"]],
  ])("for %s", async (_who, userId, refusal, [code, reason]) => {
    mockRpc.mockResolvedValue(refusedWith(refusal));

    const res = await action({
      userId,
      newEmail: "new@example.test",
      expectedUpdatedAt: LOADED_VERSION,
    });

    expect(res.error?.code).toBe(code);
    expect(mockGenerateLink).not.toHaveBeenCalled();
    expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
    expect(mockUpdateUserById).not.toHaveBeenCalled();
    expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith({
      actorId: ADMIN_ACTOR,
      action: "access.refused",
      entityType: "user",
      entityId: userId,
      afterData: { attempted_action: attempted, reason },
    });
  });
});
