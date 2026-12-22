// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { env } = vi.hoisted(() => ({
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co",
    SEND_EMAIL_HOOK_SECRET: undefined as string | undefined,
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env }));

import { requestWelcomeEmail } from "@/lib/email/request-welcome-email";
import { verifyStandardWebhook } from "../../../../../supabase/functions/_shared/verify-webhook.ts";

const SECRET = `v1,whsec_${Buffer.from("test-signing-key-32-bytes-padding!").toString("base64")}`;
const fetchMock = vi.fn();

const functionAnswers = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }));

describe("requestWelcomeEmail", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    env.SEND_EMAIL_HOOK_SECRET = SECRET;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends only the user id, signed so that the Edge Function accepts it", async () => {
    functionAnswers({ data: { sent: true }, error: null });

    expect(await requestWelcomeEmail("user-1")).toEqual({ sent: true });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ref.supabase.co/functions/v1/send-welcome-email");
    expect(JSON.parse(init.body)).toEqual({ user_id: "user-1" });
    const headers = {
      id: init.headers["webhook-id"],
      timestamp: init.headers["webhook-timestamp"],
      signature: init.headers["webhook-signature"],
    };
    expect(await verifyStandardWebhook(init.body, headers, SECRET)).toEqual({ valid: true });
  });

  it("fails without calling the function when the secret is missing", async () => {
    env.SEND_EMAIL_HOOK_SECRET = undefined;
    await expect(requestWelcomeEmail("user-1")).rejects.toThrow("SEND_EMAIL_HOOK_SECRET");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails with the code when the function refuses", async () => {
    functionAnswers({ data: null, error: { code: "EMAIL_005", message: "x" } }, 502);
    await expect(requestWelcomeEmail("user-1")).rejects.toThrow("502 EMAIL_005");
  });

  it("fails with the status when the answer is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Bad gateway", { status: 502 }));
    await expect(requestWelcomeEmail("user-1")).rejects.toThrow("502");
  });
});
