// @vitest-environment node

import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const SITE = "http://localhost:3000";
const { generateLink, logError } = vi.hoisted(() => ({ generateLink: vi.fn(), logError: vi.fn() }));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ auth: { admin: { generateLink } } }),
}));
vi.mock("@/lib/logging", () => ({ logError }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" } }));

import { POST } from "@/app/api/test-user-sign-in/route";

const LOCAL_COPY = {
  NODE_ENV: "development",
  VERCEL_ENV: undefined,
  TEST_USER_SIGN_IN: undefined,
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
};

const PREVIEW = {
  NODE_ENV: "production",
  VERCEL_ENV: "preview",
  NEXT_PUBLIC_SUPABASE_URL: "https://testref.supabase.co",
  TEST_USER_SIGN_IN: "true",
};

interface Attempt {
  body?: string;
  origin?: string | null;
}

function useSettings(settings: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
}

function signIn({ body = '{"id":"owner"}', origin = SITE }: Attempt = {}): Promise<Response> {
  const headers = origin === null ? undefined : { origin };
  return POST(new NextRequest(`${SITE}/api/test-user-sign-in`, { method: "POST", body, headers }));
}

beforeEach(() => {
  vi.clearAllMocks();
  useSettings(LOCAL_COPY);
  generateLink.mockResolvedValue({
    data: { properties: { hashed_token: "one-time" }, user: {} },
    error: null,
  });
});
afterEach(() => vi.unstubAllEnvs());

it.each(["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"])(
  "gives a one-time token of a listed user on a local copy with %s",
  async (address) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", address);
    const response = await signIn();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ data: { token_hash: "one-time" }, error: null });
  },
);

it("gives a one-time token on a preview that turned it on", async () => {
  useSettings(PREVIEW);
  expect((await signIn()).status).toBe(200);
});

it.each([undefined, "", "false", "TRUE", "1", " true"])(
  "answers 404 on a preview with TEST_USER_SIGN_IN as %j",
  async (flag) => {
    useSettings({ ...PREVIEW, TEST_USER_SIGN_IN: flag });
    await expectRefused(signIn());
  },
);

it("asks for a link that Supabase refuses to an unknown address, or it would create an account", async () => {
  await signIn();
  expect(generateLink).toHaveBeenCalledExactlyOnceWith({
    type: "recovery",
    email: "owner@example.test",
  });
});

it.each<[string, Record<string, string>]>([
  ["with production settings", { NODE_ENV: "production", VERCEL_ENV: "production" }],
  ["in a production build on this machine", { NODE_ENV: "production" }],
  ["when Vercel says production", { VERCEL_ENV: "production" }],
  ["in production, with the flag of a preview", { ...PREVIEW, VERCEL_ENV: "production" }],
  ["in a hosted build that Vercel does not name", { ...PREVIEW, VERCEL_ENV: "" }],
  ["with a hosted database", { NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co" }],
  [
    "with a host that only starts as this machine",
    { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1.example.com" },
  ],
  [
    "with this machine as the user of the address",
    { NEXT_PUBLIC_SUPABASE_URL: "http://localhost@example.com" },
  ],
  ["with no database address", { NEXT_PUBLIC_SUPABASE_URL: "" }],
])("answers 404 %s", async (_place, settings) => {
  useSettings(settings);
  await expectRefused(signIn());
});

it.each<[string, Attempt]>([
  ["from another origin", { origin: "http://localhost:4000" }],
  ["from this site by another name", { origin: "http://127.0.0.1:3000" }],
  ["from an opaque origin", { origin: "null" }],
  ["with no origin", { origin: null }],
  ["with an unknown id", { body: '{"id":"stranger"}' }],
  ["with an email", { body: '{"id":"owner@example.test"}' }],
  ["with an id that is not a text", { body: '{"id":["owner"]}' }],
  ["with no id", { body: "null" }],
  ["with a body that is not JSON", { body: "owner" }],
])("answers 404 %s", async (_attempt, attempt) => {
  await expectRefused(signIn(attempt));
});

it("reports a body that is not JSON, without what it says", async () => {
  await expectRefused(signIn({ body: "secret-of-the-visitor" }));
  await vi.waitFor(() =>
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      "test-user-sign-in",
      "The body is not JSON",
      {},
      { alert: false },
    ),
  );
});

it("reports a listed user that the database does not have", async () => {
  generateLink.mockResolvedValue({
    data: { properties: null, user: null },
    error: { code: "user_not_found", message: "User with this email not found" },
  });
  const response = await signIn();
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ data: null, error: { code: "not_found" } });
  expect(logError).toHaveBeenCalledOnce();
});

it("reports a database that does not answer", async () => {
  generateLink.mockRejectedValue(new Error("connect ECONNREFUSED"));
  const response = await signIn();
  expect(response.status).toBe(500);
  expect((await response.json()).error.code).toBe("unexpected");
  expect(logError).toHaveBeenCalledOnce();
});

async function expectRefused(answer: Promise<Response>) {
  const response = await answer;
  expect(response.status).toBe(404);
  expect(await response.text()).toBe("");
  expect(generateLink).not.toHaveBeenCalled();
}
