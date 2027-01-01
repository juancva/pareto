import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DEV_TOOLBAR_EMAILS_URL", "http://127.0.0.1:54374");
  vi.stubEnv("DEV_TOOLBAR_DATABASE_URL", "http://127.0.0.1:54373");
  vi.resetModules();
});
afterEach(() => vi.unstubAllEnvs());

async function showFooter(place: string) {
  vi.stubEnv("DEV_TOOLBAR_PLACE", place);
  const { ToolbarFooter } = await import("@/components/dev-toolbar/toolbar-footer");
  return render(<ToolbarFooter />).container;
}

it.each([
  [
    "local",
    [
      ["Emails", "http://127.0.0.1:54374"],
      ["Database", "http://127.0.0.1:54373"],
    ],
  ],
  ["preview", []],
])("on a %s copy offers the tools %j", async (place, tools) => {
  const footer = await showFooter(place);
  const links = [...footer.querySelectorAll("a")];
  expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual(tools);
});
