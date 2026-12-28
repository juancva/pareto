// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRequireAdmin, mockRpc, mockLogAudit, mockUpdateTag } = vi.hoisted(() => ({
  mockRequireAdmin: vi.fn(),
  mockRpc: vi.fn(),
  mockLogAudit: vi.fn(),
  mockUpdateTag: vi.fn(),
}));

vi.mock("@/lib/auth/action-guards", () => ({
  requireAuthAction: vi.fn(),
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

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: mockUpdateTag,
}));

vi.mock("@/lib/legal/get-legal-page", () => ({
  LEGAL_PAGES_TAG: "legal-pages",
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
      is_published: args.p_is_published,
      published_at: null,
      updated_at: "2026-05-02T03:00:00Z",
      updated_by: "u1",
      updated_by_name: "Admin",
    },
    error: null,
  }));
});

import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";

describe("upsertLegalPageAction — server-side HTML sanitization (Wave 3B)", () => {
  it("strips <script> tags before persisting", async () => {
    const result = await upsertLegalPageAction({
      slug: "terms",
      title: "Terms",
      contentHtml: "<script>alert(1)</script><p>hi</p>",
      isPublished: true,
      expectedUpdatedAt: null,
    });
    expect(result.error).toBeNull();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    const args = mockRpc.mock.calls[0]?.[1] as { p_content_html: string } | undefined;
    expect(args?.p_content_html).toBe("<p>hi</p>");
    expect(args?.p_content_html).not.toContain("<script");
  });

  it("strips inline event handlers (onclick, onerror)", async () => {
    await upsertLegalPageAction({
      slug: "privacy",
      title: "Privacy",
      contentHtml: '<p onclick="evil()">hi</p>',
      isPublished: true,
      expectedUpdatedAt: null,
    });
    const args = mockRpc.mock.calls[0]?.[1] as { p_content_html: string } | undefined;
    expect(args?.p_content_html).toBe("<p>hi</p>");
    expect(args?.p_content_html).not.toMatch(/onclick/i);
  });

  it("strips javascript: URIs from <a href>", async () => {
    await upsertLegalPageAction({
      slug: "terms",
      title: "Terms",
      contentHtml: '<a href="javascript:alert(1)">click</a>',
      isPublished: true,
      expectedUpdatedAt: null,
    });
    const args = mockRpc.mock.calls[0]?.[1] as { p_content_html: string } | undefined;
    expect(args?.p_content_html).not.toMatch(/javascript:/i);
  });

  it("strips <iframe> and <style> tags", async () => {
    await upsertLegalPageAction({
      slug: "terms",
      title: "Terms",
      contentHtml: '<iframe src="evil"></iframe><style>body{display:none}</style><p>ok</p>',
      isPublished: true,
      expectedUpdatedAt: null,
    });
    const args = mockRpc.mock.calls[0]?.[1] as { p_content_html: string } | undefined;
    expect(args?.p_content_html).toBe("<p>ok</p>");
  });

  it("preserves whitelisted tags (h1-h6, p, a[https], ul, li, strong)", async () => {
    const html =
      '<h1>Title</h1><p><strong>bold</strong> <a href="https://example.com">link</a></p><ul><li>item</li></ul>';
    await upsertLegalPageAction({
      slug: "terms",
      title: "Terms",
      contentHtml: html,
      isPublished: true,
      expectedUpdatedAt: null,
    });
    const args = mockRpc.mock.calls[0]?.[1] as { p_content_html: string } | undefined;
    expect(args?.p_content_html).toContain("<h1>Title</h1>");
    expect(args?.p_content_html).toContain("<strong>bold</strong>");
    expect(args?.p_content_html).toContain('href="https://example.com"');
    expect(args?.p_content_html).toContain("<li>item</li>");
  });

  it.each(["", "<p></p>", "<p>&nbsp;</p>", "<script>alert(1)</script>"])(
    "refuses to publish %j, which leaves no text once it is sanitized",
    async (contentHtml) => {
      const result = await upsertLegalPageAction({
        slug: "terms",
        title: "Terms",
        contentHtml,
        isPublished: true,
        expectedUpdatedAt: null,
      });
      expect(result.error?.code).toBe("legal_page_empty");
      expect(mockRpc).not.toHaveBeenCalled();
    },
  );

  it("saves an empty page that is not published", async () => {
    const result = await upsertLegalPageAction({
      slug: "terms",
      title: "Terms",
      contentHtml: "",
      isPublished: false,
      expectedUpdatedAt: null,
    });
    expect(result.error).toBeNull();
  });

  it("rejects invalid slug before sanitizing or calling the RPC", async () => {
    const result = await upsertLegalPageAction({
      slug: "evil",
      title: "x",
      contentHtml: "<p>x</p>",
      isPublished: true,
      expectedUpdatedAt: null,
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("invalid_input");
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe("upsertLegalPageAction — audit trail", () => {
  it("writes a fire-and-forget audit entry post-rpc with actor + slug discriminator", async () => {
    await upsertLegalPageAction({
      slug: "terms",
      title: "Terms v2",
      contentHtml: "<p>updated</p>",
      isPublished: true,
      expectedUpdatedAt: null,
    });

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "u1",
        action: "legal_page.updated",
        entityType: "legal_page",
        entityId: "terms",
        afterData: expect.objectContaining({
          slug: "terms",
          title: "Terms v2",
          isPublished: true,
        }),
      }),
    );
    expect(mockUpdateTag).toHaveBeenCalledWith("legal-pages");
  });

  it("audits and refreshes a saved page even when the reply is malformed", async () => {
    mockRpc.mockResolvedValueOnce({ data: { slug: "terms" }, error: null });

    const result = await upsertLegalPageAction({
      slug: "terms",
      title: "Terms v3",
      contentHtml: "<p>saved</p>",
      isPublished: false,
      expectedUpdatedAt: null,
    });

    expect(result.error?.code).toBe("unexpected");
    expect(mockUpdateTag).toHaveBeenCalledWith("legal-pages");
    expect(mockLogAudit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        afterData: { slug: "terms", title: "Terms v3", isPublished: false },
      }),
    );
  });

  it("does not write an audit entry when the RPC fails", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "boom" } });

    await upsertLegalPageAction({
      slug: "terms",
      title: "x",
      contentHtml: "<p>x</p>",
      isPublished: true,
      expectedUpdatedAt: null,
    });

    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});

describe("upsertLegalPageAction — RPC method binding (regression)", () => {
  it("invokes service.rpc as a method so `this` stays bound to the client", async () => {
    let boundToClient = false;
    mockRpc.mockImplementation(async function (
      this: unknown,
      _fn: string,
      args: Record<string, unknown>,
    ) {
      boundToClient = this != null && typeof this === "object" && "rpc" in this;
      return {
        data: {
          slug: args.p_slug,
          title: args.p_title,
          content_html: args.p_content_html,
          is_published: args.p_is_published,
          published_at: null,
          updated_at: "2026-05-02T03:00:00Z",
          updated_by: "u1",
          updated_by_name: "Admin",
        },
        error: null,
      };
    });

    const result = await upsertLegalPageAction({
      slug: "terms",
      title: "Terms",
      contentHtml: "<p>ok</p>",
      isPublished: true,
      expectedUpdatedAt: null,
    });

    expect(result.error).toBeNull();
    expect(boundToClient).toBe(true);
  });
});
