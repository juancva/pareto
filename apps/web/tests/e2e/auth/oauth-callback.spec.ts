/**
 * OAuth callback E2E suite (BUG-005).
 *
 * @priority P0 - any /callback regression breaks authenticated entry
 * @type E2E (real local Supabase + real dev server + agent-browser headless)
 * @gate process.env.E2E === "1"
 * @runtime ~10-15s with cold browser; faster with warm session
 * @pre-req
 *   1. `pnpm supabase:start` (GoTrue on http://127.0.0.1:54321)
 *   2. `pnpm dev` (Next.js on http://localhost:3000)
 *   3. `agent-browser` CLI on PATH (v0.22+, snapshot+refs model)
 *
 * Run:
 *   E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * Default `pnpm test` / `pnpm test:critical` / `pnpm test:pr` MUST skip this
 * file (gate via `describe.skipIf` at module load).
 *
 * What this covers (3 cases, per docs/qa/2026-05-19-oauth-callback-e2e-spec.md):
 *   - Case 1: missing code -> handler redirects to /error?reason=invalid-params
 *   - Case 2: invalid code -> handler redirects to /error?reason=oauth-failed
 *   - Case 3: authenticated session -> sb-* cookie is honoured, dashboard reachable
 *
 * Case 3 fixture (option A2 per ADR-0021 amendment 2026-05-19): the helper
 * mints a real Supabase JWT via signInWithPassword (GoTrue signs it with the
 * local project key) and serialises it into the sb-<ref>-auth-token cookie
 * shape @supabase/ssr expects (base64-prefixed, base64url-encoded, chunked at
 * 3180 chars). The test installs the chunks via `agent-browser cookies set`
 * before navigating. This exercises the post-/callback chain end-to-end
 * (server proxy reads cookie -> session refreshed -> dashboard renders)
 * without depending on real Google OAuth (A1, rejected: credentials policy)
 * or raw cookie bytes detached from a real GoTrue session (A3, rejected:
 * not a real session).
 *
 * Honest scope note: the handler's POSITIVE PKCE branch
 * (`exchangeCodeForSession(code)` -> success) is only reachable in production
 * via a live OAuth provider round-trip. Unit tests in
 * tests/unit/auth/callback-route.test.ts cover that branch with mocks. The
 * E2E suite above verifies the negative branches at the network level (Cases 1
 * and 2) and the post-exchange state (Case 3), which together close the gap
 * BUG-005 was filed against: "is the full chain wired correctly?"
 */

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  navigateAndReadLocation,
  readDocumentCookie,
  setCookie,
  open,
  waitNetworkIdle,
  evalJs,
  close,
} from "./helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./fixtures/oauth-session";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("E2E");
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

// Each case cold-launches Chrome via agent-browser (~3s per command, 3-4
// commands per case). Vitest's 5s default fires before the first navigation
// settles, even though the helper-level command timeout is 15s. 60s gives
// generous headroom while still failing fast on a hung daemon.
const E2E_TEST_TIMEOUT_MS = 60_000;

async function assertAppReachable(): Promise<void> {
  try {
    const res = await fetch(APP_URL, { method: "HEAD" });
    if (!res.ok && res.status !== 405) {
      throw new Error(`HEAD ${APP_URL} returned ${res.status}`);
    }
  } catch (err) {
    throw new Error(
      `Dev server is not reachable at ${APP_URL}. Run \`pnpm dev\` and retry.\n` +
        `Underlying error: ${(err as Error).message}`,
    );
  }
}

describe.skipIf(!RUN)("OAuth callback E2E (BUG-005)", () => {
  let fixture: FixtureHandle | null = null;

  beforeAll(async () => {
    await assertAppReachable();
  });

  afterEach(async () => {
    // Each agent-browser run leaves a browser process behind; close it so the
    // next case starts cold and cookies do not leak across cases.
    await close().catch(() => undefined);
  });

  it(
    "Case 1: missing code -> /error?reason=invalid-params",
    async () => {
      const location = await navigateAndReadLocation(`${APP_URL}/callback`);
      expect(location).toBe("/error?reason=invalid-params");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "Case 2: invalid code -> /error?reason=oauth-failed",
    async () => {
      const location = await navigateAndReadLocation(
        `${APP_URL}/callback?code=not-a-real-pkce-code`,
      );
      expect(location).toBe("/error?reason=oauth-failed");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "Case 3: authenticated session reaches dashboard with sb-* cookie",
    async () => {
      fixture = await provisionOAuthFixture();
      try {
        // Open the root page first so agent-browser has a context to attach the
        // cookie to. Then install every cookie chunk (sessions exceed 3180
        // chars and get chunked into <name>.0, <name>.1, ...). Finally navigate
        // to the protected route; the proxy reads our cookies the same way it
        // would after a real OAuth /callback exchange.
        await open(`${APP_URL}/`);
        for (const cookie of fixture.cookies) {
          await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
        }
        await open(`${APP_URL}/portal/dashboard`);
        await waitNetworkIdle();
        const location = await evalJs("location.pathname + location.search");

        expect(location.startsWith("/portal/dashboard")).toBe(true);

        const cookieString = await readDocumentCookie();
        // sb-* is the @supabase/ssr cookie family. The exact observed cookie
        // name (sb-127-auth-token on the local stack) is documented in
        // docs/qa/2026-05-19-oauth-callback-e2e-spec.md so the verification
        // checklist can cite it without parsing the cookie string here.
        expect(cookieString).toMatch(/sb-127-auth-token/);
      } finally {
        await fixture.cleanup();
        fixture = null;
      }
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
