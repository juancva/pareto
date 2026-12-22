import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { mockGetUser, mockRequestWelcomeEmail, mockLogError } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockRequestWelcomeEmail: vi.fn(),
  mockLogError: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: mockGetUser } }),
}));
vi.mock("@/lib/logging", () => ({ logError: mockLogError }));
vi.mock("@/lib/email/request-welcome-email", () => ({
  requestWelcomeEmail: mockRequestWelcomeEmail,
}));

import { POST } from "@/app/api/auth/post-signup-email/route";

let userId = 0;
const signIn = () => {
  const id = `user-${++userId}`;
  mockGetUser.mockResolvedValue({ data: { user: { id } } });
  return id;
};

const requestWelcome = (body: unknown = {}) =>
  POST(
    new NextRequest("http://localhost/api/auth/post-signup-email", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

describe("POST /api/auth/post-signup-email", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks for the email of the signed-in user, whatever the body says", async () => {
    const id = signIn();
    mockRequestWelcomeEmail.mockResolvedValueOnce({ sent: true });
    const res = await requestWelcome({ user_id: "someone-else", email: "other@example.com" });
    expect(await res.json()).toEqual({ ok: true });
    expect(mockRequestWelcomeEmail.mock.calls).toEqual([[id]]);
  });

  it("asks for nothing without a session", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await requestWelcome()).status).toBe(401);
    expect(mockRequestWelcomeEmail).not.toHaveBeenCalled();
  });

  it("stops one user after five requests in a minute", async () => {
    signIn();
    mockRequestWelcomeEmail.mockResolvedValue({ sent: false });
    for (let i = 0; i < 5; i++) expect((await requestWelcome()).status).toBe(200);
    expect((await requestWelcome()).status).toBe(429);
    expect(mockRequestWelcomeEmail).toHaveBeenCalledTimes(5);
  });

  it("reports a repeat as skipped", async () => {
    signIn();
    mockRequestWelcomeEmail.mockResolvedValueOnce({ sent: false });
    expect(await (await requestWelcome()).json()).toEqual({ ok: true, skipped: true });
  });

  it("logs a failure and answers 502", async () => {
    signIn();
    mockRequestWelcomeEmail.mockRejectedValueOnce(new Error("answered 502 EMAIL_001"));
    expect((await requestWelcome()).status).toBe(502);
    expect(mockLogError).toHaveBeenCalledOnce();
  });
});
