// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireAdmin, mockRpc, mockLogAudit, mockUpdateTag } = vi.hoisted(() => ({
  mockRequireAdmin: vi.fn(),
  mockRpc: vi.fn(),
  mockLogAudit: vi.fn(),
  mockUpdateTag: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireActiveUserAction: vi.fn(),
  requireAdminAction: mockRequireAdmin,
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ rpc: mockRpc }),
}));

vi.mock("@/lib/logging", () => ({
  logError: vi.fn(),
  logAudit: mockLogAudit,
}));

vi.mock("@/lib/supabase/anon", () => ({ createAnonServerClient: vi.fn() }));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (load: unknown) => load,
  updateTag: mockUpdateTag,
}));

const FAKE_CTX = {
  user: { id: "u1" },
  supabase: { rpc: mockRpc },
  profile: { id: "u1", app_role: "admin" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRequireAdmin.mockResolvedValue(FAKE_CTX);
  mockLogAudit.mockResolvedValue(undefined);
  mockRpc.mockImplementation(async (_fn: string, args: Record<string, unknown>) => ({
    data: {
      slug: args.p_slug,
      title: args.p_title,
      content_html: args.p_content_html,
      updated_at: "2026-05-02T03:00:00Z",
    },
    error: null,
  }));
});

import { upsertLegalPageAction } from "@/lib/legal/server-actions";

describe("upsertLegalPageAction — server-side HTML sanitization", () => {
  it("strips <script> tags before persisting", async () => {
    const result = await upsertLegalPageAction({
      slug: "terms",
      contentHtml: "<script>alert(1)</script><p>hi</p>",
      expectedUpdatedAt: null,
    });
    expect(result.error).toBeNull();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    const args = mockRpc.mock.calls[0]?.[1] as { p_content_html: string } | undefined;
    expect(args).toMatchObject({
      p_title: "Terms of service",
      p_content_html: "<p>hi</p>",
      p_is_published: true,
    });
  });

  it.each(["", "<p></p>", "<p>&nbsp;</p>", "<script>alert(1)</script>"])(
    "refuses to publish %j, which leaves no text once it is sanitized",
    async (contentHtml) => {
      const result = await upsertLegalPageAction({
        slug: "terms",
        contentHtml,
        expectedUpdatedAt: null,
      });
      expect(result.error?.code).toBe("legal_page_empty");
      expect(mockRpc).not.toHaveBeenCalled();
    },
  );

  it("rejects invalid slug before sanitizing or calling the RPC", async () => {
    const result = await upsertLegalPageAction({
      slug: "evil",
      contentHtml: "<p>x</p>",
      expectedUpdatedAt: null,
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe("upsertLegalPageAction — audit trail", () => {
  it("saves over the version that was loaded, and records who did it", async () => {
    const expectedUpdatedAt = "2026-05-02T01:00:00Z";
    await upsertLegalPageAction({
      slug: "terms",
      contentHtml: "<p>updated</p>",
      expectedUpdatedAt,
    });

    expect(mockRpc).toHaveBeenCalledExactlyOnceWith(
      "upsert_legal_page",
      expect.objectContaining({
        p_slug: "terms",
        p_expected_updated_at: expectedUpdatedAt,
        p_actor_id: "u1",
      }),
    );
    expect(mockRpc.mock.contexts[0]).toHaveProperty("rpc");
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "u1",
        action: "legal_page.updated",
        entityType: "legal_page",
        entityId: "terms",
        afterData: { slug: "terms", title: "Terms of service" },
      }),
    );
    expect(mockUpdateTag).toHaveBeenCalledWith("legal-pages");
  });

  it("audits and refreshes a saved page even when the reply is malformed", async () => {
    mockRpc.mockResolvedValueOnce({ data: { slug: "terms" }, error: null });

    const result = await upsertLegalPageAction({
      slug: "terms",
      contentHtml: "<p>saved</p>",
      expectedUpdatedAt: null,
    });

    expect(result.error?.code).toBe("unexpected");
    expect(mockUpdateTag).toHaveBeenCalledWith("legal-pages");
    expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        afterData: { slug: "terms", title: "Terms of service" },
      }),
    );
  });

  it("does not write an audit entry when the RPC fails", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "boom" } });

    await upsertLegalPageAction({
      slug: "terms",
      contentHtml: "<p>x</p>",
      expectedUpdatedAt: null,
    });

    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});
