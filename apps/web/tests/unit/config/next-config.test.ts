import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import { ADMIN_ROUTES } from "@/lib/routes";

async function redirectSources(): Promise<string[]> {
  const redirects = await nextConfig.redirects!();
  if (!Array.isArray(redirects)) throw new Error("next.config redirects must be a list");
  return redirects.map((redirect) => redirect.source);
}

describe("next.config redirects", () => {
  it("leaves /admin to its page, the only place that picks the landing screen", async () => {
    expect(await redirectSources()).not.toContain(ADMIN_ROUTES.root);
  });
});
