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

async function securityHeader(name: string): Promise<string> {
  const [everyRoute] = await nextConfig.headers!();
  const header = everyRoute.headers.find(({ key }) => key === name);
  if (!header) throw new Error(`next.config does not send ${name}`);
  return header.value;
}

describe("next.config security headers", () => {
  it("forbids framing in both the old and the new header", async () => {
    expect(await securityHeader("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(await securityHeader("X-Frame-Options")).toBe("DENY");
  });

  it("forces HTTPS on this host only, because a fork's other subdomains may still need HTTP", async () => {
    const hsts = await securityHeader("Strict-Transport-Security");
    expect(hsts).toMatch(/^max-age=\d+/);
    expect(hsts).not.toMatch(/includeSubDomains|preload/i);
  });

  it("turns off each motion sensor by its real name", async () => {
    const features = (await securityHeader("Permissions-Policy")).split(", ");
    expect(features).toEqual(
      expect.arrayContaining(["accelerometer=()", "gyroscope=()", "magnetometer=()"]),
    );
    expect(features).not.toContain("sensors=()");
  });
});
