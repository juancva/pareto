/**
 * SSR metadata smoke test (integration).
 *
 * @priority P1 - integration: validates SSR metadata reaches HTML output
 * @type Integration (real Next.js HTTP fetch)
 * @critical-path No - SEO/social drift detector, not a deploy gate
 * @runtime ~3-5s (fetch only; assumes server is already running)
 * @gate process.env.SSR_SMOKE === "1"
 * @dependencies running Next.js server at TEST_BASE_URL (pnpm build && pnpm start, or pnpm dev)
 *
 * What this validates (against the raw HTML served by Next.js SSR):
 *   1. <title> tag is present and matches expected pattern
 *   2. <meta name="description"> is present and non-empty
 *   3. <meta property="og:title"> is present
 *   4. <meta property="og:description"> is present
 *
 * Why this exists (build-new CP-04, 2026-05-23):
 *   Pareto does NOT validate that `export const metadata` in each page actually reaches
 *   the rendered HTML. A misconfigured layout, a Suspense boundary swallowing metadata,
 *   or a future Next.js bug can silently strip <title>/og:* tags. SEO and social previews
 *   degrade until someone notices manually. This test fetches the served HTML and asserts
 *   the head tags exist.
 *
 * Gate via env var so default `pnpm test:integration` stays clean (no server prerequisite):
 *   SSR_SMOKE=1 TEST_BASE_URL=http://localhost:3000 pnpm test:ssr
 *
 * CI/local workflow:
 *   pnpm build && pnpm start &
 *   sleep 5
 *   SSR_SMOKE=1 pnpm test:ssr
 *
 * Note: routes under (auth) group inherit layout metadata by design (rule:
 * `mandatory-page-metadata.md`). We assert that the inherited metadata renders.
 *
 * Standard: .claude/skills/project-standards/reference/testing-tooling.md (SSR Smoke Test section)
 */

import { describe, expect, it } from "vitest";

const RUN = process.env.SSR_SMOKE === "1";
const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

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
