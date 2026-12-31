import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ToolbarFooter } from "@/components/dev-toolbar/toolbar-footer";

afterEach(() => vi.unstubAllEnvs());

it.each([
  ["local", ["Emails", "Database"]],
  ["preview", []],
])("on a %s copy offers Devices and the tools %j", (place, tools) => {
  vi.stubEnv("DEV_TOOLBAR_PLACE", place);
  const { container } = render(<ToolbarFooter onDevices={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Devices" })).toBeTruthy();
  const links = [...container.querySelectorAll("a")].map((link) => link.textContent);
  expect(links).toEqual(tools);
});
