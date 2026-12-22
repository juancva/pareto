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
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");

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
        await open(`${APP_URL}/`);
        for (const cookie of fixture.cookies) {
          await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
        }
        await open(`${APP_URL}/portal/dashboard`);
        await waitNetworkIdle();
        const location = await evalJs("location.pathname + location.search");

        expect(location.startsWith("/portal/dashboard")).toBe(true);

        const cookieString = await readDocumentCookie();
        expect(cookieString).toMatch(/sb-127-auth-token/);
      } finally {
        await fixture.cleanup();
        fixture = null;
      }
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
