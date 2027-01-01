import { describe, expect, it } from "vitest";
import {
  click,
  evalJs,
  open,
  waitForHydration,
  waitForSelector,
  waitForText,
} from "./auth/helpers/agent-browser";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const SIGN_UP_LINK = "a[href^='/sign-up']";
const LOGIN_LINK = "a[href^='/login']";
const ROUTE_AND_SEGMENTS = 2;

const REFRESH_WHILE_EVERY_PREFETCH_FAILS = `(() => {
  const send = window.fetch;
  window.failedPrefetches = 0;
  let refreshed;
  const theRefreshIsOnScreen = new Promise((resolve) => (refreshed = resolve));
  window.fetch = async (input, init) => {
    const headers = new Headers(init?.headers);
    if (headers.has("next-router-prefetch") || headers.has("next-router-segment-prefetch")) {
      await theRefreshIsOnScreen;
      window.failedPrefetches += 1;
      return new Response("", { status: 503 });
    }
    const response = await send(input, init);
    if (headers.has("rsc")) {
      const onceShown = () => requestAnimationFrame(() => requestIdleCallback(refreshed));
      response.clone().text().then(onceShown);
    }
    return response;
  };
  window.next.router.refresh();
})()`;

const STOP_THE_REFRESH_OF_THE_APP = `(() => {
  const send = window.fetch;
  window.fetch = (input, init) =>
    init?.method === "HEAD" ? Promise.reject(new TypeError("offline")) : send(input, init);
})()`;

const theDevServerPrefetchesNothing = async () =>
  (await evalJs("String(document.querySelector('nextjs-portal') !== null)")) === "true";

const waitForThePrefetchOf = (path: string) =>
  expect
    .poll(
      async () => {
        const requests = `performance.getEntriesByType("resource").map(({ name }) => new URL(name))`;
        const isThePrefetch = `(url) => url.pathname === "${path}" && url.searchParams.has("_rsc")`;
        return Number(await evalJs(`${requests}.filter(${isThePrefetch}).length`));
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThanOrEqual(ROUTE_AND_SEGMENTS);

describe.skipIf(!RUN)("A refresh of the page (E2E)", () => {
  it("keeps the page when the links on it fail to prefetch", async (test) => {
    await open(`${APP_URL}/login?return-url=%2Finvitation`);
    await evalJs(STOP_THE_REFRESH_OF_THE_APP);
    await waitForHydration(SIGN_UP_LINK);
    test.skip(await theDevServerPrefetchesNothing(), "needs next start");
    await waitForThePrefetchOf("/sign-up");
    await click(SIGN_UP_LINK);
    await waitForSelector("input[name=confirmPassword]");
    await waitForThePrefetchOf("/login");

    await evalJs(REFRESH_WHILE_EVERY_PREFETCH_FAILS);

    await expect
      .poll(async () => Number(await evalJs("window.failedPrefetches")), { timeout: 15_000 })
      .toBeGreaterThan(0);
    await waitForText("Create a new account", 3_000);
    await click(LOGIN_LINK);
    await waitForText("Enter your email below", 5_000);
  });
});
