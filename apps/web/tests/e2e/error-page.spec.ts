/**
 * /error page rendering E2E suite.
 *
 * @priority P2 - terminal error page; verifies the reason->message mapping renders
 * @type E2E (real dev server + agent-browser headless). Public route, no auth.
 * @gate process.env.E2E === "1"
 * @pre-req `pnpm dev` (Next.js on http://localhost:3000)
 *
 * Run: E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * The /error page (apps/web/app/(auth)/error/page.tsx) reads the `reason` search
 * param and renders a friendly message from ERROR_MESSAGES, falling back to a
 * generic message for an unknown reason. This is a Server Component reading
 * searchParams, so an e2e render is the honest test (no DOM/unit shortcut).
 */

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { open, waitNetworkIdle, evalJs, close } from "./auth/helpers/agent-browser";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("E2E");
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const E2E_TEST_TIMEOUT_MS = 60_000;

async function bodyTextAt(reason: string): Promise<string> {
  await open(`${APP_URL}/error?reason=${encodeURIComponent(reason)}`);
  // ErrorContent is a Suspense-streamed Server Component; poll until the stable
  // title element has streamed in rather than relying on a fixed settle.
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

  // One representative reason is sufficient at P2: it proves the page resolves the
  // `reason` search param and renders the mapped message through the Suspense-streamed
  // Server Component. (Per-reason coverage of the ERROR_MESSAGES map lives at the
  // pure-data level; a multi-navigation e2e flakes on agent-browser session reuse.)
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
