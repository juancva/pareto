import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DEV_TOOLBAR_EMAILS_URL", "http://127.0.0.1:54374");
  vi.stubEnv("DEV_TOOLBAR_DATABASE_URL", "http://127.0.0.1:54373");
  vi.resetModules();
});
afterEach(() => vi.unstubAllEnvs());

async function showFooter(place: string, isChanging = false) {
  vi.stubEnv("DEV_TOOLBAR_PLACE", place);
  const { ToolbarFooter } = await import("@/components/dev-toolbar/toolbar-footer");
  return render(<ToolbarFooter isChanging={isChanging} showsDevices={false} onDevices={vi.fn()} />)
    .container;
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
])("on a %s copy offers Devices and the tools %j", async (place, tools) => {
  const footer = await showFooter(place);
  expect(screen.getByRole("button", { name: "Devices" })).toHaveProperty("disabled", false);
  expect(screen.queryByRole("status")).toBeNull();
  const links = [...footer.querySelectorAll("a")];
  expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual(tools);
});

it("waits for a change of user, whose error Devices would hide", async () => {
  await showFooter("local", true);
  expect(screen.getByRole("button", { name: "Devices" })).toHaveProperty("disabled", true);
  expect(screen.getByRole("status", { name: "Changing user" })).toBeTruthy();
});
