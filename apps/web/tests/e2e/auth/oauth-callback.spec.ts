import { afterEach, describe, expect, it } from "vitest";
import {
  readDocumentCookie,
  setCookie,
  open,
  close,
  waitForUrlContains,
} from "./helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./fixtures/oauth-session";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 60_000;

describe.skipIf(!RUN)("OAuth callback E2E", () => {
  let fixture: FixtureHandle | null = null;

  afterEach(async () => {
    await close().catch(() => undefined);
  });

  it(
    "Case 1: missing code -> /error?reason=invalid-params",
    async () => {
      await open(`${APP_URL}/callback`);
      const location = await waitForUrlContains("/error?");
      expect(location).toBe("/error?reason=invalid-params");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "Case 2: invalid code -> /error?reason=oauth-failed",
    async () => {
      await open(`${APP_URL}/callback?code=not-a-real-pkce-code`);
      const location = await waitForUrlContains("/error?");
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
        await open(`${APP_URL}/portal`);
        const location = await waitForUrlContains("/portal/o/", 20_000);
        expect(location.startsWith("/portal/o/")).toBe(true);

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
