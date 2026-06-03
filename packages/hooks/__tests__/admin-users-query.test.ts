/**
 * Unit tests for adminUsersQueryOptions pagination-field fallback (audit-cert C1).
 * A partial envelope (RPC returns data but omits total/page/page_size/total_pages)
 * must map to 0, never NaN/undefined, so the pagination UI never renders NaN.
 * Mirrors the sibling notifications factory (?? 0).
 *
 * @priority P1
 * @type Unit
 * @critical-path No
 *
 * @pareto/db, errors, and storage are mocked; no real Supabase connection.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockToAppError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@pareto/db", () => ({ createClient: vi.fn(() => ({ rpc: mockRpc })) }));
vi.mock("@pareto/db/errors", () => ({
  toAppError: mockToAppError,
  FALLBACK_MESSAGE: "Something went wrong. Please try again.",
}));
vi.mock("@pareto/db/storage", () => ({
  getPublicStorageUrl: vi.fn(() => "https://example.test/avatar.png"),
  STORAGE_BUCKETS: { AVATARS: "avatars" },
}));

import { adminUsersQueryOptions } from "../src/queries/admin-users";

function makeMockClient() {
  return { rpc: mockRpc } as unknown as Parameters<typeof adminUsersQueryOptions>[0];
}

beforeEach(() => vi.clearAllMocks());

describe("adminUsersQueryOptions pagination fallback (C1)", () => {
  it("maps a partial envelope (no pagination fields) to 0, never NaN/undefined", async () => {
    mockRpc.mockResolvedValue({ data: { data: [] }, error: null });

    const opts = adminUsersQueryOptions(makeMockClient(), { page: 1 });
    const result = await opts.queryFn!({} as never);

    expect(result.total).toBe(0);
    expect(result.page).toBe(0);
    expect(result.pageSize).toBe(0);
    expect(result.totalPages).toBe(0);
    // Guard against the original bug: NaN/undefined leaking into the UI.
    for (const v of [result.total, result.page, result.pageSize, result.totalPages]) {
      expect(Number.isNaN(v)).toBe(false);
      expect(v).not.toBeUndefined();
    }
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
