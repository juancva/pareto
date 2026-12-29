// @vitest-environment node

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../utils/request-without-session";

const APP = join(__dirname, "../../../app");
const HTTP_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

type Access = "protected" | { publicBecause: string };

const DECOY: Access = {
  publicBecause: "it is bait: it answers 404 and alerts (decoy-path.test.ts)",
};

const ACCESS: Record<string, Access> = {
  "GET /callback": { publicBecause: "it exchanges the login code for the session" },
  "POST /api/auth/logout": {
    publicBecause: "it only ends the caller's own session, and an expired one must still log out",
  },
  "GET /api/internal/[[...path]]": DECOY,
  "POST /api/internal/[[...path]]": DECOY,
  "PUT /api/internal/[[...path]]": DECOY,
  "PATCH /api/internal/[[...path]]": DECOY,
  "DELETE /api/internal/[[...path]]": DECOY,
  "OPTIONS /api/internal/[[...path]]": DECOY,
};

type Handler = (
  request: NextRequest,
  context: { params: Promise<Record<string, string | string[]>> },
) => Promise<Response>;

function urlPath(file: string): string {
  const segments = file.split("/").slice(0, -1);
  return `/${segments.filter((segment) => !/^(\(.*\)|@.*)$/.test(segment)).join("/")}`;
}

const PARAM = "00000000-0000-4000-8000-000000000001";

function openWithoutSession(name: string, handler: Handler): Promise<Response> {
  const [method, route = ""] = name.split(" ");
  const params: Record<string, string | string[]> = {};
  const path = route.replace(/\[+(\.{3})?([^\]]+)\]+/g, (_segment, catchAll, param) => {
    params[param] = catchAll ? [PARAM] : PARAM;
    return PARAM;
  });
  const request = new NextRequest(new URL(path, "http://localhost:3000"), { method });
  return handler(request, { params: Promise.resolve(params) });
}

const files = readdirSync(APP, { recursive: true, encoding: "utf8" }).filter((file) =>
  /(^|\/)route\.[jt]sx?$/.test(file),
);
const handlers = new Map<string, Handler>();
for (const file of files) {
  const exported: Record<string, Handler> = await import(join(APP, file));
  for (const method of HTTP_METHODS) {
    const handler = exported[method];
    if (handler) handlers.set(`${method} ${urlPath(file)}`, handler);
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

  it("opens a dynamic route with a value for each part, so a missing one never explains a 401", async () => {
    const response = await openWithoutSession(
      "GET /api/accounts/[id]/files/[...path]",
      async (request, { params }) => Response.json({ url: request.url, params: await params }),
    );
    expect(await response.json()).toEqual({
      url: `http://localhost:3000/api/accounts/${PARAM}/files/${PARAM}`,
      params: { id: PARAM, path: [PARAM] },
    });
  });

  it.each([...handlers].filter(([name]) => ACCESS[name] === "protected"))(
    "%s answers 401 without a session",
    async (name, handler) => {
      expect((await openWithoutSession(name, handler)).status).toBe(401);
    },
  );
});
