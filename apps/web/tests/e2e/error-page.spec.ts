import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { open, waitNetworkIdle, evalJs, close } from "./auth/helpers/agent-browser";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 60_000;

async function bodyTextAt(reason: string): Promise<string> {
  await open(`${APP_URL}/error?reason=${encodeURIComponent(reason)}`);
  let text = "";
  for (let i = 0; i < 20; i++) {
    await waitNetworkIdle();
    text = await evalJs("document.body.innerText");
    if (text.includes("Sorry, something went wrong")) return text;
  }
  return text;
}

describe.skipIf(!RUN)("/error page rendering (E2E)", () => {
  beforeAll(async () => {
    const res = await fetch(APP_URL, { method: "HEAD" });
    if (!res.ok && res.status !== 405) {
      throw new Error(`Dev server not reachable at ${APP_URL}. Run pnpm dev.`);
    }
  });

  afterEach(async () => {
    await close().catch(() => undefined);
  });

  it(
    "renders the mapped message for a known reason (oauth-failed)",
    async () => {
      const text = await bodyTextAt("oauth-failed");
      expect(text).toContain("Sorry, something went wrong");
      expect(text).toContain("Authentication failed");
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
