import { render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ToolbarFooter } from "@/components/dev-toolbar/toolbar-footer";

afterEach(() => vi.unstubAllEnvs());

it("links to the emails and the database of a local copy", () => {
  vi.stubEnv("DEV_TOOLBAR_PLACE", "local");
  const { container } = render(<ToolbarFooter />);
  expect([...container.querySelectorAll("a")].map((link) => link.textContent)).toEqual([
    "Emails",
    "Database",
  ]);
});

it("shows nothing on a preview, which has neither", () => {
  vi.stubEnv("DEV_TOOLBAR_PLACE", "preview");
  const { container } = render(<ToolbarFooter />);
  expect(container.innerHTML).toBe("");
});
