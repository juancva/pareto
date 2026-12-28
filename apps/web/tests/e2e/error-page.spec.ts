import { afterEach, describe, it } from "vitest";
import { open, waitForText, close } from "./auth/helpers/agent-browser";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 60_000;

describe.skipIf(!RUN)("/error page rendering (E2E)", () => {
  afterEach(async () => {
    await close().catch(() => undefined);
  });

  it(
    "renders the mapped message for a known reason (oauth-failed)",
    async () => {
      await open(`${APP_URL}/error?reason=oauth-failed`);
      await waitForText("Sorry, something went wrong");
      await waitForText("Authentication failed");
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
