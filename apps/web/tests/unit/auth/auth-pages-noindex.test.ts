// @vitest-environment node

import { describe, expect, it, vi } from "vitest";
import * as authLayout from "@/app/(auth)/layout";
import sitemap from "@/app/sitemap";
import { PUBLIC_AUTH_ROUTES } from "@/lib/auth/routes";

vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" } }));

describe("auth pages in search engines", () => {
  it("asks search engines not to index them", () => {
    expect(authLayout).toHaveProperty("metadata.robots", { index: false, follow: false });
  });

  it("does not list them in the sitemap", () => {
    const paths = sitemap().map(({ url }) => new URL(url).pathname);
    expect(paths.filter((path) => PUBLIC_AUTH_ROUTES.includes(path))).toEqual([]);
  });
});
