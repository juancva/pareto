import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbClient } from "@repo/db/types";

import { adminAuditLogsQueryOptions } from "../src/queries/admin-audit-logs";
import { adminUsersQueryOptions } from "../src/queries/admin-users";
import { appSettingsQueryOptions } from "../src/queries/app-settings";
import {
  emailHistoryQueryOptions,
  emailTemplatesQueryOptions,
  emailVersionQueryOptions,
} from "../src/queries/email-templates";
import { legalPagesQueryOptions } from "../src/queries/legal";
import { profileQueryOptions } from "../src/queries/profile";

const rpc = vi.fn();
const storage = {
  from: (bucket: string) => ({
    getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${bucket}/${path}` } }),
  }),
};
const client = { rpc, storage } as unknown as DbClient;
const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });

const RAW_USER = {
  id: "user-111",
  public_id: "user_7YWHMfk9JZe1LMQ5",
  email: "elena.reyes@example.test",
  first_name: "Elena",
  last_name: null,
  avatar_url: "elena.webp",
  app_role: "standard",
  is_active: false,
  created_at: "2025-02-01T00:00:00Z",
  updated_at: "2025-02-02",
  deactivated_at: "2025-02-03T00:00:00Z",
  last_sign_in_at: "2025-02-04T00:00:00Z",
  last_active_at: null,
};
const RAW_USERS = { data: [RAW_USER], total: 42, page: 2, page_size: 10, total_pages: 5 };

const RAW_LOG = {
  id: "log-001",
  user_id: "user-abc",
  user_public_id: "user_7YWHMfk9JZe1LMQ5",
  user_first_name: "Carlos",
  user_last_name: "Mendez",
  user_email: "carlos.mendez@example.test",
  user_avatar_url: null,
  action: "user.role_changed",
  entity_type: "user",
  entity_id: "user-def",
  before_data: { app_role: "standard" },
  after_data: { app_role: "admin" },
  ip_address: "192.168.1.1",
  created_at: "2025-03-15T10:00:00Z",
};
const RAW_LOGS = { data: [RAW_LOG], has_more: true, next_cursor: "cursor-2", total_count: null };

const RAW_PAGE = {
  slug: "terms",
  title: "Terms of service",
  content_html: "<p>These are the terms.</p>",
  updated_at: "2026-05-01T10:00:00Z",
};

const RAW_EMAIL = {
  template_key: "reset_password",
  version: 3,
  name: "Reset password",
  subject: "New words",
  body: { type: "doc", content: [] },
  button_label: "Go",
  button_url: null,
  published_at: "2026-05-01T10:00:00Z",
  published_by_name: null,
};

const RAW_PROFILE = {
  id: "user-abc",
  email: "maria.garcia@example.test",
  first_name: "Maria",
  last_name: null,
  avatar_url: "maria.webp",
  theme_preference: "dark",
  app_role: "standard",
  is_active: true,
  updated_at: "2025-03-01",
};

beforeEach(() => {
  vi.clearAllMocks();
  queries.clear();
});

const USERS_PARAMS = {
  page: 2,
  pageSize: 10,
  search: "",
  role: null,
  status: null,
  sortBy: "created_at",
  sortDir: "desc",
};
const LOGS_PARAMS = {
  cursor: "cursor-1",
  pageSize: 10,
  search: null,
  action: null,
  entityType: "user",
  dateFrom: null,
  dateTo: null,
};

const usersFrom = (reply: unknown) => {
  rpc.mockResolvedValue({ data: reply, error: null });
  return queries.fetchQuery(adminUsersQueryOptions(client, USERS_PARAMS));
};
const logsFrom = (reply: unknown) => {
  rpc.mockResolvedValue({ data: reply, error: null });
  return queries.fetchQuery(adminAuditLogsQueryOptions(client, LOGS_PARAMS));
};
const settingsFrom = (reply: unknown) => {
  rpc.mockResolvedValue({ data: reply, error: null });
  return queries.fetchQuery(appSettingsQueryOptions(client));
};
const legalPagesFrom = (reply: unknown) => {
  rpc.mockResolvedValue({ data: reply, error: null });
  return queries.fetchQuery(legalPagesQueryOptions(client));
};

const emailsFrom = (reply: unknown) => {
  rpc.mockResolvedValue({ data: reply, error: null });
  return queries.fetchQuery(emailTemplatesQueryOptions(client));
};

const profileFrom = (reply: unknown) => {
  rpc.mockResolvedValue({ data: reply, error: null });
  return queries.fetchQuery(profileQueryOptions(client));
};

describe("what a screen gets from a reply of the database", () => {
  it("the users, with their photo and the totals of the page", async () => {
    expect(await usersFrom(RAW_USERS)).toEqual({
      users: [
        {
          id: "user-111",
          publicId: "user_7YWHMfk9JZe1LMQ5",
          email: "elena.reyes@example.test",
          firstName: "Elena",
          lastName: null,
          avatarUrl: "https://cdn/avatars/elena.webp",
          appRole: "standard",
          isActive: false,
          createdAt: "2025-02-01T00:00:00Z",
          updatedAt: "2025-02-02",
          lastSignInAt: "2025-02-04T00:00:00Z",
          lastActiveAt: null,
        },
      ],
      total: 42,
      totalPages: 5,
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_admin_users", {
      p_page: 2,
      p_page_size: 10,
      p_search: "",
      p_role: undefined,
      p_status: undefined,
      p_sort_by: "created_at",
      p_sort_dir: "desc",
    });
  });

  it("the audit log, with the cursor of the next page", async () => {
    expect(await logsFrom(RAW_LOGS)).toEqual({
      data: [
        {
          id: "log-001",
          userId: "user-abc",
          userPublicId: "user_7YWHMfk9JZe1LMQ5",
          userFirstName: "Carlos",
          userLastName: "Mendez",
          userEmail: "carlos.mendez@example.test",
          userAvatarUrl: null,
          action: "user.role_changed",
          entityType: "user",
          entityId: "user-def",
          beforeData: { app_role: "standard" },
          afterData: { app_role: "admin" },
          ipAddress: "192.168.1.1",
          createdAt: "2025-03-15T10:00:00Z",
        },
      ],
      hasMore: true,
      nextCursor: "cursor-2",
      totalCount: undefined,
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_admin_audit_logs", {
      p_cursor: "cursor-1",
      p_page_size: 10,
      p_search: undefined,
      p_action: undefined,
      p_entity_type: "user",
      p_date_from: undefined,
      p_date_to: undefined,
    });
  });

  it("the settings, and none when the reply is empty", async () => {
    const raw = { key: "site_name", value: "Pareto", description: null, updated_at: "version-1" };
    expect(await settingsFrom([raw])).toEqual([
      { key: "site_name", value: "Pareto", description: null, updatedAt: "version-1" },
    ]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_app_settings");
    queries.clear();
    expect(await settingsFrom(null)).toEqual([]);
  });

  it("the legal pages", async () => {
    expect(await legalPagesFrom([RAW_PAGE])).toEqual([
      {
        slug: "terms",
        title: "Terms of service",
        contentHtml: "<p>These are the terms.</p>",
        updatedAt: "2026-05-01T10:00:00Z",
      },
    ]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_all_legal_pages");
  });

  it("the emails, without written text when the original is in use", async () => {
    const original = { ...RAW_EMAIL, subject: null, body: null, button_label: null };
    const email = {
      key: "reset_password",
      version: 3,
      name: "Reset password",
      publishedAt: "2026-05-01T10:00:00Z",
      publishedByName: null,
    };
    expect(await emailsFrom([RAW_EMAIL, original])).toEqual([
      {
        ...email,
        edited: {
          subject: "New words",
          body: { type: "doc", content: [] },
          button_label: "Go",
          button_url: null,
        },
      },
      { ...email, edited: null },
    ]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_email_templates");
  });

  it("a page of the history of an email", async () => {
    const raw = {
      version: 3,
      is_original: true,
      published_at: "2026-05-01T10:00:00Z",
      published_by_name: null,
    };
    rpc.mockResolvedValue({
      data: { data: [raw], has_more: true, next_cursor: "cursor-2" },
      error: null,
    });
    const options = emailHistoryQueryOptions(client, "reset_password", "cursor-1");
    expect(await queries.fetchQuery(options)).toEqual({
      data: [
        {
          version: 3,
          isOriginal: true,
          publishedAt: "2026-05-01T10:00:00Z",
          publishedByName: null,
        },
      ],
      hasMore: true,
      nextCursor: "cursor-2",
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_email_template_history", {
      p_template_key: "reset_password",
      p_cursor: "cursor-1",
      p_page_size: 20,
    });
  });

  it("the text of one version, or none when it is the original", async () => {
    const { subject, body, button_label, button_url } = RAW_EMAIL;
    const content = { subject, body, button_label, button_url };
    const read = (version: number, data: unknown) => {
      rpc.mockResolvedValue({ data, error: null });
      const options = { enabled: true };
      return queries.fetchQuery(emailVersionQueryOptions(client, "welcome", version, options));
    };
    expect(await read(3, content)).toEqual({ edited: content });
    const original = { subject: null, body: null, button_label: null, button_url: null };
    expect(await read(2, original)).toEqual({ edited: null });
    expect(rpc).toHaveBeenLastCalledWith("get_email_template_version", {
      p_template_key: "welcome",
      p_version: 2,
    });
  });

  it("the profile, or none for a person without one", async () => {
    expect(await profileFrom(RAW_PROFILE)).toEqual({
      id: "user-abc",
      email: "maria.garcia@example.test",
      firstName: "Maria",
      lastName: null,
      avatarUrl: "https://cdn/avatars/maria.webp",
      themePreference: "dark",
      appRole: "standard",
      isActive: true,
      updatedAt: "2025-03-01",
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_my_profile");
    queries.clear();
    expect(await profileFrom(null)).toBeNull();
  });

  it("a light theme for one it does not know, which must not lock anyone out", async () => {
    const profile = await profileFrom({ ...RAW_PROFILE, theme_preference: "sepia" });
    expect(profile?.themePreference).toBe("light");
  });
});

describe("a malformed reply is refused instead of shown", () => {
  const { total, page, page_size, total_pages } = RAW_USERS;
  const totals = { total, page, page_size, total_pages };

  it.each([
    ["users without page totals", () => usersFrom({ data: [] })],
    ["users without rows", () => usersFrom({ data: null, ...totals })],
    [
      "a user with an unknown role",
      () => usersFrom({ data: [{ ...RAW_USER, app_role: "root" }], ...totals }),
    ],
    [
      "a user without a version",
      () => usersFrom({ data: [{ ...RAW_USER, updated_at: undefined }], ...totals }),
    ],
    [
      "an audit entry without its action",
      () => logsFrom({ ...RAW_LOGS, data: [{ ...RAW_LOG, action: null }] }),
    ],
    ["a legal page without its text", () => legalPagesFrom([{ ...RAW_PAGE, content_html: null }])],
    ["an email without its version", () => emailsFrom([{ ...RAW_EMAIL, version: null }])],
    ["a profile with an unknown role", () => profileFrom({ ...RAW_PROFILE, app_role: "unknown" })],
  ])("%s", async (_what, read) => {
    await expect(read()).rejects.toMatchObject({
      code: "unexpected",
      cause: { message: expect.stringContaining("Unexpected reply from get_") },
    });
  });
});

it.each([
  ["get_admin_users", () => queries.fetchQuery(adminUsersQueryOptions(client, USERS_PARAMS))],
  [
    "get_admin_audit_logs",
    () => queries.fetchQuery(adminAuditLogsQueryOptions(client, LOGS_PARAMS)),
  ],
  ["get_app_settings", () => queries.fetchQuery(appSettingsQueryOptions(client))],
  ["get_all_legal_pages", () => queries.fetchQuery(legalPagesQueryOptions(client))],
  ["get_email_templates", () => queries.fetchQuery(emailTemplatesQueryOptions(client))],
  ["get_my_profile", () => queries.fetchQuery(profileQueryOptions(client))],
])("a refusal of %s reaches the screen with its code", async (_name, read) => {
  rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "permission denied" } });
  await expect(read()).rejects.toMatchObject({ code: "forbidden" });
});
