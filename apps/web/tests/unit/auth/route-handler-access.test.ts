// @vitest-environment node

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const APP = join(__dirname, "../../../app");
const HTTP_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

type Access = "protected" | { publicBecause: string };

const ACCESS: Record<string, Access> = {
  "GET /callback": { publicBecause: "it exchanges the login code for the session" },
  "POST /api/auth/logout": {
    publicBecause: "it only ends the caller's own session, and an expired one must still log out",
  },
  "POST /api/auth/post-signup-email": "protected",
};

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], get: () => undefined, set: () => undefined }),
  headers: async () => new Headers(),
}));

vi.hoisted(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
});

type Handler = (
  request: NextRequest,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

function urlPath(file: string): string {
  const segments = file.split("/").slice(0, -1);
  return `/${segments.filter((segment) => !/^(\(.*\)|@.*)$/.test(segment)).join("/")}`;
}

const files = readdirSync(APP, { recursive: true, encoding: "utf8" }).filter((file) =>
  /(^|\/)route\.[jt]sx?$/.test(file),
);
const handlers = new Map<string, Handler>();
for (const file of files) {
  const exported: Record<string, Handler> = await import(join(APP, file));
  for (const method of HTTP_METHODS.filter((name) => name in exported)) {
    handlers.set(`${method} ${urlPath(file)}`, exported[method]);
  }
}

describe("access to route handlers", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("no network in this test")));
  });

  it("finds the route handlers", () => {
    expect([...handlers.keys()]).toContain("GET /callback");
  });

  it("marks each one public or protected, because the login redirect skips /api", () => {
    expect([...handlers.keys()].filter((name) => !(name in ACCESS))).toEqual([]);
  });

  it("keeps no public mark for a handler that is gone", () => {
    const markedPublic = Object.keys(ACCESS).filter((name) => ACCESS[name] !== "protected");
    expect(markedPublic.filter((name) => !handlers.has(name))).toEqual([]);
  });

  it.each([...handlers].filter(([name]) => ACCESS[name] === "protected"))(
    "%s answers 401 without a session",
    async (name, handler) => {
      const [method, path] = name.split(" ");
      const request = new NextRequest(new URL(path, "http://localhost:3000"), { method });
      const response = await handler(request, { params: Promise.resolve({}) });
      expect(response.status).toBe(401);
    },
  );
});
