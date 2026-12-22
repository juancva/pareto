import { describe, expect, it } from "vitest";
import { suiteAddress } from "../utils/suite-address";

const RUN = process.env.SSR_SMOKE === "1";
const BASE_URL = suiteAddress("APP_URL");

type Route = {
  path: string;
  titleMatch: RegExp;
};

const PUBLIC_ROUTES: Route[] = [
  { path: "/", titleMatch: /\S+/ },
  { path: "/login", titleMatch: /log\s*in|sign\s*in/i },
  { path: "/sign-up", titleMatch: /sign\s*up|create/i },
];

function extractTag(html: string, regex: RegExp): string | null {
  const match = html.match(regex);
  return match ? (match[1] ?? match[0]) : null;
}

describe.skipIf(!RUN)("SSR metadata smoke", () => {
  for (const route of PUBLIC_ROUTES) {
    describe(`route: ${route.path}`, () => {
      it("returns 200 and renders required head tags", async () => {
        let res: Response;
        try {
          res = await fetch(`${BASE_URL}${route.path}`, {
            headers: { "User-Agent": "ssr-smoke-test" },
          });
        } catch (err) {
          throw new Error(
            `Failed to fetch ${BASE_URL}${route.path}. Is the Next.js server running? (pnpm build && pnpm start). Original: ${(err as Error).message}`,
          );
        }

        expect(res.status, `HTTP status for ${route.path}`).toBe(200);

        const html = await res.text();

        const title = extractTag(html, /<title[^>]*>([^<]+)<\/title>/i);
        expect(title, `<title> missing on ${route.path}`).not.toBeNull();
        expect(title!.trim(), `<title> empty on ${route.path}`).not.toBe("");
        expect(title!, `<title> "${title}" does not match ${route.titleMatch}`).toMatch(
          route.titleMatch,
        );

        const description = extractTag(
          html,
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
        );
        expect(description, `<meta name="description"> missing on ${route.path}`).not.toBeNull();
        expect(description!.trim().length, `description empty on ${route.path}`).toBeGreaterThan(0);

        const ogTitle = extractTag(
          html,
          /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
        );
        expect(ogTitle, `<meta property="og:title"> missing on ${route.path}`).not.toBeNull();

        const ogDescription = extractTag(
          html,
          /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
        );
        expect(
          ogDescription,
          `<meta property="og:description"> missing on ${route.path}`,
        ).not.toBeNull();
      });
    });
  }
});

describe.skipIf(RUN)("SSR metadata smoke (gated)", () => {
  it("skips unless SSR_SMOKE=1 is set", () => {
    expect(true).toBe(true);
  });
});
