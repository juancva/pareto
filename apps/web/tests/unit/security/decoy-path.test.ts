// @vitest-environment node

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, reportError } = vi.hoisted(() => ({ rpc: vi.fn(), reportError: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc }) }));
vi.mock("@/lib/observability", () => ({ reportError }));
vi.mock("@/lib/logging/keep-server-alive", () => ({ keepServerAliveUntil: vi.fn() }));

import robots from "@/app/robots";
import * as decoy from "@/app/api/internal/[[...path]]/route";

function open(ip: string, method: keyof typeof decoy = "GET") {
  return decoy[method](
    new NextRequest("http://localhost:3000/api/internal/bypass-auth?key=secret", {
      method,
      headers: { "x-forwarded-for": ip, "user-agent": "probe" },
    }),
  );
}

describe("the decoy path", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpc.mockResolvedValue({ error: null });
  });

  it.each(["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const)(
    "answers %s with an empty 404, and alerts",
    async (method) => {
      const response = open(`203.0.113.${method.length}`, method);
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("");
      await vi.waitFor(() => expect(reportError).toHaveBeenCalledTimes(1));
    },
  );

  it("records who came and where, without the query", async () => {
    open("203.0.113.50");
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    expect(rpc).toHaveBeenCalledWith("log_event", {
      p_level: "error",
      p_source: "security.decoy",
      p_message: expect.stringContaining("probing"),
      p_context: {
        method: "GET",
        path: "/api/internal/bypass-auth",
        ip: "203.0.113.50",
        user_agent: "probe",
      },
    });
  });

  it("keeps the first 200 characters of what the visitor chooses", async () => {
    decoy.GET(
      new NextRequest(`http://localhost:3000/api/internal/${"a".repeat(300)}`, {
        headers: { "x-forwarded-for": "203.0.113.51", "user-agent": "b".repeat(300) },
      }),
    );
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    const { path, user_agent } = rpc.mock.calls[0]?.[1].p_context;
    expect(path).toHaveLength(200);
    expect(user_agent).toHaveLength(200);
  });

  it("records at most 20 visits a minute from one address", async () => {
    for (let visit = 0; visit < 21; visit++) open("203.0.113.52");
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(20));
  });

  it("is not announced in robots.txt", () => {
    expect(JSON.stringify(robots())).not.toContain("internal");
  });
});
