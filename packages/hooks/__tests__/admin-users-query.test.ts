import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockToAppError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@repo/db", () => ({ createClient: vi.fn(() => ({ rpc: mockRpc })) }));
vi.mock("@repo/db/errors", () => ({
  toAppError: mockToAppError,
}));
vi.mock("@repo/db/storage", () => ({
  getPublicStorageUrl: vi.fn(() => "https://example.test/avatar.png"),
  STORAGE_BUCKETS: { AVATARS: "avatars" },
}));

import { adminUsersQueryOptions } from "../src/queries/admin-users";

function makeMockClient() {
  return { rpc: mockRpc } as unknown as Parameters<typeof adminUsersQueryOptions>[0];
}

beforeEach(() => vi.clearAllMocks());

const RAW_USER = {
  id: "user-111",
  public_id: "user_7YWHMfk9JZe1LMQ5",
  email: "elena.reyes@example.com",
  first_name: "Elena",
  last_name: null,
  avatar_url: null,
  app_role: "standard",
  is_active: true,
  created_at: "2025-02-01T00:00:00Z",
  updated_at: "2025-02-02T00:00:00Z",
  deactivated_at: null,
  last_sign_in_at: null,
  last_active_at: null,
};
const PAGE = { total: 1, page: 1, page_size: 10, total_pages: 1 };

async function readUsers(reply: unknown) {
  mockRpc.mockResolvedValue({ data: reply, error: null });
  return adminUsersQueryOptions(makeMockClient()).queryFn!({} as never);
}

describe("adminUsersQueryOptions", () => {
  it.each([
    ["no page totals", { data: [] }],
    ["no rows field", { data: null, ...PAGE }],
    ["a user with an unknown role", { data: [{ ...RAW_USER, app_role: "root" }], ...PAGE }],
    ["a user without a version", { data: [{ ...RAW_USER, updated_at: undefined }], ...PAGE }],
  ])("refuses a reply with %s instead of showing it", async (_case, reply) => {
    await expect(readUsers(reply)).rejects.toThrow("Unexpected reply from get_admin_users");
  });

  it("reads a user whose optional fields are empty", async () => {
    const { users } = await readUsers({ data: [RAW_USER], ...PAGE });
    expect(users).toMatchObject([{ id: "user-111", lastName: null, lastActiveAt: null }]);
  });

  it("passes through real pagination values when present", async () => {
    mockRpc.mockResolvedValue({
      data: { data: [], total: 42, page: 2, page_size: 10, total_pages: 5 },
      error: null,
    });

    const opts = adminUsersQueryOptions(makeMockClient(), { page: 2 });
    const result = await opts.queryFn!({} as never);

    expect(result.total).toBe(42);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(10);
    expect(result.totalPages).toBe(5);
  });
});
