// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockLogError, mockRpc, mockReadLegalPage, published } = vi.hoisted(() => ({
  mockLogError: vi.fn(),
  mockRpc: vi.fn(),
  mockReadLegalPage: vi.fn(),
  published: new Map<string, number>(),
}));

vi.mock("@/lib/logging", () => ({ logError: mockLogError }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc: mockRpc }) }));
vi.mock("@/lib/legal/get-legal-page", () => ({
  getLegalPage: () => {
    throw new Error("a cached page cannot decide what was accepted");
  },
  readLegalPage: mockReadLegalPage,
}));

import { recordShownConsent } from "@/lib/auth/record-consent";

const SOURCE = "action.auth.record_consent";
let testsRun = 0;

const record = (shownVersions: string | undefined, userId: string | undefined = "user-123") =>
  recordShownConsent({
    source: SOURCE,
    shownVersions,
    userId,
    requestHeaders: new Headers({
      "user-agent": "vitest",
      "x-forwarded-for": `203.0.113.${testsRun}`,
    }),
  });

const expectOneAlert = (context: unknown = expect.anything()) =>
  expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
    SOURCE,
    "The consent was not recorded",
    context,
    { alert: true },
  );

describe("recordShownConsent", () => {
  beforeEach(() => {
    testsRun += 1;
    vi.clearAllMocks();
    published.set("terms", 3).set("privacy", 2);
    mockReadLegalPage.mockImplementation(async (slug: string) => {
      const version = published.get(slug);
      return version === undefined ? null : { slug, version };
    });
    mockRpc.mockResolvedValue({ data: null, error: null });
  });

  it("records the versions the page showed", async () => {
    expect(await record("3,2")).toBeNull();
    expect(mockRpc.mock.calls).toEqual([
      [
        "record_consent",
        {
          p_user_id: "user-123",
          p_slug: "terms",
          p_version: 3,
          p_ip_address: `203.0.113.${testsRun}`,
          p_user_agent: "vitest",
        },
      ],
      ["record_consent", expect.objectContaining({ p_slug: "privacy", p_version: 2 })],
    ]);
  });

  it("records nothing for a page left open while the terms changed, and raises an alert", async () => {
    published.set("terms", 4);
    expect(await record("3,2")).toBe("unexpected");
    expect(mockRpc).not.toHaveBeenCalled();
    expectOneAlert();
  });

  it.each(["1", "9,8", "2,3", "3", "3,2,1", undefined])(
    "records nothing and raises an alert for the versions %s",
    async (shownVersions) => {
      await record(shownVersions);
      expect(mockRpc).not.toHaveBeenCalled();
      expectOneAlert(expect.objectContaining({ versions: shownVersions ?? "none" }));
    },
  );

  it.each(["3,2 maria@example.test", "<script>", "3".repeat(60)])(
    "does not log the text %s, which did not come from the page",
    async (shownVersions) => {
      await record(shownVersions);
      expectOneAlert(expect.objectContaining({ versions: "unreadable" }));
    },
  );

  it("raises an alert when there is nobody to attribute the consent to", async () => {
    await record("3,2", "");
    expect(mockRpc).not.toHaveBeenCalled();
    expectOneAlert(expect.objectContaining({ hasSession: false }));
  });

  it("raises no alert when no terms are published", async () => {
    published.clear();
    expect(await record(undefined)).toBeNull();
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it("records nothing when a page was unpublished after it was shown, and raises an alert", async () => {
    published.delete("privacy");
    await record("3,2");
    expect(mockRpc).not.toHaveBeenCalled();
    expectOneAlert(expect.objectContaining({ versions: "3,2" }));
  });

  it("raises an alert for each document that the database refuses", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "refused" } });
    expect(await record("3,2")).toBe("unexpected");
    expect(mockLogError.mock.calls.map(([, , context]) => context)).toEqual([
      { slug: "terms", error: "refused" },
      { slug: "privacy", error: "refused" },
    ]);
  });

  it("still answers that one failed when the next one is recorded", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "refused" } });
    expect(await record("3,2")).toBe("unexpected");
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expectOneAlert({ slug: "terms", error: "refused" });
  });

  it("raises an alert instead of throwing when the published versions cannot be read", async () => {
    mockReadLegalPage.mockRejectedValue(new Error("database down"));
    expect(await record("3,2")).toBe("unexpected");
    expectOneAlert({ error: "database down" });
  });
});
