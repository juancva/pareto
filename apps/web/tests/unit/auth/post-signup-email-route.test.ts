import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { mockServiceRpc, mockSendEmail } = vi.hoisted(() => ({
  mockServiceRpc: vi.fn(),
  mockSendEmail: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "user-1", email: "new@example.com" } } }),
    },
  }),
}));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ rpc: mockServiceRpc }),
}));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail: mockSendEmail }));
vi.mock("@/lib/email/get-brand", () => ({
  getBrand: async () => ({ appName: "Acme", supportEmail: "", dashboardUrl: "https://x.test" }),
}));

import { POST } from "@/app/api/auth/post-signup-email/route";

const requestWelcome = () =>
  POST(new NextRequest("http://localhost/api/auth/post-signup-email", { method: "POST" }));

const recordedStatuses = () =>
  mockServiceRpc.mock.calls
    .filter(([name]) => name === "log_email")
    .map(([, args]) => args.p_status);

describe("POST /api/auth/post-signup-email", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockServiceRpc.mockImplementation(async (name: string) => ({
      data: name === "get_notification_flag",
      error: null,
    }));
  });

  it("records nothing when the send fails, so a retry is not blocked as already sent", async () => {
    mockSendEmail.mockResolvedValueOnce({
      data: null,
      error: { code: "EMAIL_002", message: "Email service temporarily unavailable." },
    });

    expect((await requestWelcome()).status).toBe(502);
    expect(recordedStatuses()).toEqual([]);

    mockSendEmail.mockResolvedValueOnce({ data: { id: "email-1" }, error: null });

    expect((await requestWelcome()).status).toBe(200);
    expect(recordedStatuses()).toEqual(["sent"]);
  });
});
