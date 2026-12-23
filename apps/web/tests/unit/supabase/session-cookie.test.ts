import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const jar = vi.hoisted(() => ({ getAll: vi.fn(() => []), set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("@supabase/ssr", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@supabase/ssr")>();
  const createBrowserClient = (url: string, key: string, options: object) =>
    actual.createBrowserClient(url, key, { ...options, isSingleton: false });
  return { ...actual, createBrowserClient };
});

const base64Url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const NOW = Math.floor(Date.now() / 1000);
const session = {
  access_token: `${base64Url({ alg: "HS256", typ: "JWT" })}.${base64Url({ sub: "u1", exp: NOW + 3600 })}.c2ln`,
  refresh_token: "refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: NOW + 3600,
  user: { id: "u1" },
};
const credentials = { email: "a@example.com", password: "irrelevant" };

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "key");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(session)),
  );
});

async function cookieOfTheServer() {
  const { createClient } = await import("@/lib/supabase/server");
  await (await createClient()).auth.signInWithPassword(credentials);
  return vi.mocked(jar.set).mock.lastCall as unknown as [string, string, { secure?: boolean }];
}

async function cookieOfTheProxy() {
  const { updateSession } = await import("@/lib/supabase/proxy");
  const expired = { ...session, expires_at: NOW - 10 };
  const cookie = `sb-127-auth-token=base64-${base64Url(expired)}`;
  const request = new NextRequest("http://localhost:3000/", { headers: { cookie } });
  return (await updateSession(request)).headers.get("set-cookie");
}

async function cookieOfTheBrowser() {
  const write = vi.spyOn(document, "cookie", "set");
  const { createClient } = await import("@repo/db");
  await createClient().auth.signInWithPassword(credentials);
  return write.mock.lastCall?.[0];
}

it.each([
  ["https://app.example.com", true],
  ["http://app.example.com", true],
  ["http://localhost.example.com", true],
  ["http://localhost:3000", false],
  ["http://127.0.0.1:3000", false],
])("on %s every client writes the session cookie with Secure: %s", async (site, isSecure) => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", site);

  const [name, , options] = await cookieOfTheServer();
  expect(name).toBe("sb-127-auth-token");
  expect(Boolean(options.secure)).toBe(isSecure);

  const written = [await cookieOfTheProxy(), await cookieOfTheBrowser()];
  for (const cookie of written) {
    expect(cookie).toContain("sb-127-auth-token=");
    expect(/; *secure/i.test(cookie ?? "")).toBe(isSecure);
  }
});

it("tells a CDN not to store the end of a session that had a sign-in pending", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://app.example.com");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ code: "refresh_token_not_found" }, { status: 400 })),
  );
  const expired = { ...session, expires_at: NOW - 10 };
  const cookie = [
    `sb-127-auth-token=base64-${base64Url(expired)}`,
    `sb-127-auth-token-flows-code-verifier=base64-${base64Url(["pending-flow"])}`,
    `sb-127-auth-token-flow-pending-flow-code-verifier=base64-${base64Url("verifier")}`,
  ].join("; ");
  const request = new NextRequest("http://localhost:3000/portal/dashboard", {
    headers: { cookie },
  });

  const { updateSession } = await import("@/lib/supabase/proxy");
  const response = await updateSession(request);

  expect(response.headers.get("location")).toContain("/login");
  expect(response.headers.get("cache-control")).toContain("no-store");
  const cleared = response.cookies.getAll().filter(({ value }) => value === "");
  expect(cleared.map(({ name }) => name).sort()).toEqual([
    "sb-127-auth-token",
    "sb-127-auth-token-flow-pending-flow-code-verifier",
    "sb-127-auth-token-flows-code-verifier",
  ]);
});
