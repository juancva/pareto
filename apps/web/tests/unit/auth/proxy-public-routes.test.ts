import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-key",
    NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  },
}));

vi.mock("@/lib/marketing/site-config", () => ({
  MARKETING_PUBLIC_PREFIXES: ["/blog"],
}));

import { isPublicRoute } from "@/lib/supabase/proxy";

describe("isPublicRoute — auth route exact-match (C03 regression)", () => {
  it("exact auth route is public", () => {
    expect(isPublicRoute("/login")).toBe(true);
    expect(isPublicRoute("/logout")).toBe(true);
    expect(isPublicRoute("/sign-up")).toBe(true);
    expect(isPublicRoute("/forgot-password")).toBe(true);
    expect(isPublicRoute("/callback")).toBe(true);
    expect(isPublicRoute("/confirm")).toBe(true);
  });

  it("descendant of auth route requires auth (descendant-trap fix)", () => {
    expect(isPublicRoute("/logout/confirm")).toBe(false);
    expect(isPublicRoute("/login/sso")).toBe(false);
    expect(isPublicRoute("/sign-up/verify")).toBe(false);
    expect(isPublicRoute("/callback/oauth")).toBe(false);
  });

  it("legal prefix and its descendants are public", () => {
    expect(isPublicRoute("/legal")).toBe(true);
    expect(isPublicRoute("/legal/terms")).toBe(true);
    expect(isPublicRoute("/legal/privacy")).toBe(true);
  });

  it("root exact-match is public, authenticated sub-routes are not", () => {
    expect(isPublicRoute("/")).toBe(true);
    expect(isPublicRoute("/portal/dashboard")).toBe(false);
    expect(isPublicRoute("/admin/users")).toBe(false);
  });

  it("public crawler files are public (WQ4: llms.txt + robots/sitemap/manifest)", () => {
    expect(isPublicRoute("/llms.txt")).toBe(true);
    expect(isPublicRoute("/robots.txt")).toBe(true);
    expect(isPublicRoute("/sitemap.xml")).toBe(true);
    expect(isPublicRoute("/manifest.json")).toBe(true);
  });
});
